from __future__ import annotations

import html
import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import parse_qs, quote_plus, unquote, urlparse

import requests
from bs4 import BeautifulSoup

from . import config

CATALOG_FILE = config.KB_DIR / "learning_resources.json"
STUDY_GUIDES = json.loads((config.ROOT / "app" / "study_guides.json").read_text(encoding="utf8"))
BROWSER_UA = {"User-Agent": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
                             "Chrome/124.0 Safari/537.36"), "Accept-Language": "en-US,en;q=0.9"}
TYPE_LABEL = {"roadmap": "Roadmap", "docs": "Docs", "tutorial": "Tutorial", "course": "Course", "interactive": "Practice",
              "article": "Article", "repo": "GitHub", "video": "Video", "search": "Search"}
_catalog_cache = {"mtime": None, "topics": []}
_link_cache: dict[str, tuple[float, bool | None]] = {}


def load_catalog() -> list[dict]:
    if not CATALOG_FILE.is_file():
        return []
    mtime = CATALOG_FILE.stat().st_mtime
    if _catalog_cache["mtime"] != mtime:
        data = json.loads(CATALOG_FILE.read_text(encoding="utf-8"))
        _catalog_cache.update(mtime=mtime, topics=data.get("topics", []))
    return _catalog_cache["topics"]


def _alias_pattern(alias: str) -> re.Pattern:
    return re.compile(r"(?<![\w+#])" + re.escape(alias.lower()) + r"(?![\w+#])", re.I)


def resolve_topic(text: str) -> dict | None:
    best, best_score = None, 0
    for entry in load_catalog():
        names = [entry["topic"]] + entry.get("aliases", [])
        score = sum(len(n) for n in names if _alias_pattern(n).search(text or ""))
        if score > best_score:
            best, best_score = entry, score
    return best


def resolve_question(category: str, question: str) -> dict | None:
    return resolve_topic(question) or resolve_topic(f"{category} {question}")


def quick_links(category: str, question: str, limit: int = 2) -> str:
    entry = resolve_question(category, question)
    if not entry:
        return ""
    links = ", ".join(f"[{r['title']}]({r['url']})" for r in entry["resources"][:limit])
    return f"Study next ({entry['topic']}): {links}"


SKIP_LABEL = re.compile(r"\d|years?|degree|bachelor|master|experience|communication|team|motivat|responsib", re.I)


def collect_topics(gap_report: dict | None, weak: list[dict], requested: list[str]) -> list[dict]:
    merged: dict[str, dict] = {}

    def add(label: str, reason: str, priority: int, force: bool = False):
        entry = resolve_topic(label)
        if not entry and not force and (len(label) > 30 or SKIP_LABEL.search(label)):
            return
        key = entry["topic"] if entry else label.strip().lower()
        item = merged.setdefault(key, {"label": entry["topic"] if entry else label.strip(), "entry": entry,
                                       "reasons": [], "priority": 0})
        if reason not in item["reasons"]:
            item["reasons"].append(reason)
        item["priority"] = max(item["priority"], priority)

    for label in requested:
        if label.strip():
            add(label, "Requested by you", 200, force=True)
    for w in weak:
        entry = resolve_question(w.get("category", ""), w.get("question", ""))
        add(entry["topic"] if entry else w.get("category", "") or w["question"],
            f"Weak mock-interview answer ({w['score']}/10): {w['question'][:70]}", 90)
    if gap_report:
        table = {("missing", "must"): (100, "Missing must-have in this vacancy"), ("partial", "must"): (70, "Only partially covered must-have"),
                 ("missing", "nice"): (40, "Missing nice-to-have"), ("partial", "nice"): (20, "Partially covered nice-to-have")}
        for it in gap_report["items"]:
            key = ("missing" if it["verdict"] == "unverified" else it["verdict"], it["kind"])
            if key in table:
                add(it["skill"], table[key][1], table[key][0])
    return sorted(merged.values(), key=lambda t: -t["priority"])


def link_alive(url: str) -> bool | None:
    cached = _link_cache.get(url)
    if cached and time.time() - cached[0] < 6 * 3600:
        return cached[1]
    result: bool | None = None
    try:
        r = requests.head(url, headers=BROWSER_UA, allow_redirects=True, timeout=6)
        if r.status_code in (404, 410):
            r = requests.get(url, headers=BROWSER_UA, allow_redirects=True, timeout=8, stream=True)
            r.close()
            result = False if r.status_code in (404, 410) else True
        else:
            result = True
    except requests.RequestException:
        result = None
    _link_cache[url] = (time.time(), result)
    return result


def drop_dead(resources: list[dict]) -> list[dict]:
    if not resources:
        return resources
    with ThreadPoolExecutor(max_workers=8) as pool:
        alive = list(pool.map(lambda r: link_alive(r["url"]), resources))
    return [r for r, ok in zip(resources, alive) if ok is not False]


def _walk(node):
    if isinstance(node, dict):
        if "videoRenderer" in node:
            yield node["videoRenderer"]
        for v in node.values():
            yield from _walk(v)
    elif isinstance(node, list):
        for v in node:
            yield from _walk(v)


def _minutes(length: str) -> float:
    parts = [int(p) for p in re.findall(r"\d+", length or "")]
    if len(parts) == 2:
        return parts[0] + parts[1] / 60
    if len(parts) == 3:
        return parts[0] * 60 + parts[1] + parts[2] / 60
    return 0.0


def parse_youtube_results(page: str, n: int = 2) -> list[dict]:
    m = re.search(r"var ytInitialData = (\{.*?\});</script>", page, re.S)
    if not m:
        return []
    out = []
    for vr in _walk(json.loads(m.group(1))):
        length = (vr.get("lengthText") or {}).get("simpleText", "")
        if not vr.get("videoId") or not length or _minutes(length) < 4:
            continue
        out.append({"type": "video", "source": "youtube", "url": f"https://www.youtube.com/watch?v={vr['videoId']}",
                    "title": html.unescape(vr["title"]["runs"][0]["text"]),
                    "note": ", ".join(x for x in ((vr.get("ownerText") or {}).get("runs", [{}])[0].get("text", ""), length) if x)})
        if len(out) >= n:
            break
    return out


def youtube_videos(topic: str, n: int = 2) -> list[dict]:
    query = f"{topic} tutorial for beginners"
    try:
        if config.YOUTUBE_API_KEY:
            r = requests.get("https://www.googleapis.com/youtube/v3/search", timeout=10, params={
                "part": "snippet", "type": "video", "maxResults": n, "q": query, "relevanceLanguage": "en",
                "key": config.YOUTUBE_API_KEY})
            r.raise_for_status()
            return [{"type": "video", "source": "youtube", "url": f"https://www.youtube.com/watch?v={i['id']['videoId']}",
                     "title": html.unescape(i["snippet"]["title"]), "note": i["snippet"]["channelTitle"]}
                    for i in r.json().get("items", []) if i.get("id", {}).get("videoId")]
        r = requests.get("https://www.youtube.com/results", params={"search_query": query, "hl": "en"},
                         headers=BROWSER_UA, timeout=10)
        return parse_youtube_results(r.text, n)
    except Exception:
        return []


def parse_ddg_results(page: str, n: int = 2) -> list[dict]:
    out = []
    for a in BeautifulSoup(page, "html.parser").select("a.result__a"):
        href = a.get("href", "")
        if "uddg=" in href:
            href = unquote(parse_qs(urlparse(href).query).get("uddg", [""])[0])
        host = urlparse(href).netloc
        if not href.startswith("http") or "duckduckgo.com" in host or "youtube.com" in host:
            continue
        out.append({"type": "article", "source": "web", "url": href, "title": a.get_text(" ", strip=True)[:120], "note": host})
        if len(out) >= n:
            break
    return out


def web_articles(topic: str, n: int = 2) -> list[dict]:
    try:
        r = requests.post("https://html.duckduckgo.com/html/", data={"q": f"{topic} tutorial for beginners"},
                          headers=BROWSER_UA, timeout=10)
        return parse_ddg_results(r.text, n)
    except Exception:
        return []


def search_links(topic: str) -> list[dict]:
    q = quote_plus(f"{topic} tutorial")
    return [{"type": "search", "source": "search", "title": f"Search YouTube: {topic} tutorial",
             "url": f"https://www.youtube.com/results?search_query={q}", "note": "search results page"},
            {"type": "search", "source": "search", "title": f"Search the web: {topic} tutorial",
             "url": f"https://duckduckgo.com/?q={q}", "note": "search results page"}]


def build_plan(topics: list[dict], max_topics: int = 4, online: bool = True, progress=None) -> list[dict]:
    progress = progress or (lambda _t: None)
    chosen = topics[:max_topics]
    plan = []
    for i, t in enumerate(chosen, 1):
        progress(f"Finding materials {i}/{len(chosen)}: {t['label']}")
        curated = [{**r, "source": "curated"} for r in (t["entry"]["resources"] if t["entry"] else [])][:4]
        if online:
            curated = drop_dead(curated)
        extra = []
        if online:
            extra += youtube_videos(t["label"])
            if not t["entry"]:
                extra += web_articles(t["label"])
        if not any(r["type"] == "video" for r in extra):
            extra += search_links(t["label"])[:1]
        if not t["entry"] and not any(r["source"] == "web" for r in extra):
            extra += search_links(t["label"])[1:]
        plan.append({"topic": t["label"], "reasons": t["reasons"], "resources": curated + extra})
    return plan


def plan_markdown(plan: list[dict], title: str = "") -> str:
    if not plan:
        return "No learning topics were found."
    lines = ["**Learning plan**" + (f" for {title}" if title else ""), ""]
    for item in plan:
        lines.append(f"### {item['topic']}")
        lines.append("Why: " + "; ".join(item["reasons"]))
        for r in item["resources"]:
            note = f" ({r['note']})" if r.get("note") else ""
            lines.append(f"- {TYPE_LABEL.get(r['type'], r['type'])}: [{r['title']}]({r['url']}){note}")
        lines.append("")
    return "\n".join(lines).strip()
