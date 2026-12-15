from __future__ import annotations

import json
import re
from urllib.parse import parse_qs, urlparse

import requests
from bs4 import BeautifulSoup

MAX_CHARS = 12000
URL_RE = re.compile(r"https?://[^\s<>\"')]+")
HEADERS = {
    "User-Agent": ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                   "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9,uk;q=0.8",
}
SITES = {"linkedin.com": "linkedin", "dou.ua": "dou", "djinni.co": "djinni", "work.ua": "workua"}
SITE_LABELS = {"linkedin": "LinkedIn", "dou": "DOU", "djinni": "Djinni", "workua": "Work.ua", "other": "web page"}

SELECTORS = {
    "linkedin": {
        "title": ["h2.top-card-layout__title", "h1.top-card-layout__title", "h1", "h2"],
        "company": ["a.topcard__org-name-link", ".topcard__flavor a", ".topcard__flavor"],
        "body": ["div.show-more-less-html__markup", ".description__text", ".show-more-less-html"],
    },
    "dou": {
        "title": ["h1.g-h2", "h1"],
        "company": [".l-n a", ".company a"],
        "body": [".b-typo.vacancy-section", ".vacancy-section", ".l-vacancy"],
    },
    "djinni": {
        "title": ["h1"],
        "company": ["a[href*='/jobs/?company']", "[class*='company']"],
        "body": [".job-post__description", ".js-job-description", "[class*='job-post__description']"],
    },
    "workua": {
        "title": ["h1#h1-name", "h1"],
        "company": ["a[href*='/jobs/by-company/']", "[class*='company']"],
        "body": ["#job-description", ".b-vacancy-full", "div.card"],
    },
}
NOISE_TAGS = ["script", "style", "noscript", "nav", "header", "footer", "aside", "form", "svg", "iframe"]


class VacancyError(RuntimeError):
    pass


def find_url(text: str) -> str | None:
    match = URL_RE.search(text or "")
    return match.group(0).rstrip(".,;") if match else None


def detect_site(url: str) -> str:
    host = urlparse(url).netloc.lower()
    for domain, name in SITES.items():
        if host == domain or host.endswith("." + domain):
            return name
    return "other"


def linkedin_job_id(url: str) -> str | None:
    query = parse_qs(urlparse(url).query)
    if "currentJobId" in query:
        return query["currentJobId"][0]
    match = re.search(r"/jobs/view/(?:[^/?]*-)?(\d{6,})", url)
    return match.group(1) if match else None


def clean_text(text: str) -> str:
    text = text.replace("\xa0", " ")
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    out, blank = [], 0
    for line in lines:
        if line:
            out.append(line)
            blank = 0
        else:
            blank += 1
            if blank == 1 and out:
                out.append("")
    return "\n".join(out).strip()


def html_to_text(node) -> str:
    for br in node.find_all("br"):
        br.replace_with("\n")
    for li in node.find_all("li"):
        li.insert(0, "- ")
        li.append("\n")
    for block in node.find_all(["p", "div", "ul", "ol", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "section"]):
        block.append("\n")
    return clean_text(node.get_text(""))


def _first_text(soup, selectors) -> str:
    for selector in selectors:
        try:
            node = soup.select_one(selector)
        except Exception:
            node = None
        if node:
            text = " ".join(node.get_text(" ").split())
            if text:
                return text
    return ""


def _first_node(soup, selectors):
    for selector in selectors:
        try:
            node = soup.select_one(selector)
        except Exception:
            node = None
        if node and len(node.get_text(" ", strip=True)) > 80:
            return node
    return None


def _jsonld_job(soup) -> dict | None:
    for script in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(script.string or script.get_text() or "")
        except (json.JSONDecodeError, TypeError):
            continue
        queue = data if isinstance(data, list) else [data]
        for item in list(queue):
            if isinstance(item, dict) and isinstance(item.get("@graph"), list):
                queue.extend(item["@graph"])
        for item in queue:
            if not isinstance(item, dict):
                continue
            kind = item.get("@type")
            kinds = kind if isinstance(kind, list) else [kind]
            if "JobPosting" in kinds:
                org = item.get("hiringOrganization")
                company = org.get("name", "") if isinstance(org, dict) else (org or "")
                location = ""
                loc = item.get("jobLocation")
                if isinstance(loc, list) and loc:
                    loc = loc[0]
                if isinstance(loc, dict):
                    address = loc.get("address", {})
                    if isinstance(address, dict):
                        location = ", ".join(str(address.get(k, "")) for k in
                                             ("addressLocality", "addressCountry") if address.get(k))
                description = item.get("description", "") or ""
                text = html_to_text(BeautifulSoup(description, "html.parser")) if "<" in description \
                    else clean_text(description)
                return {"title": item.get("title", ""), "company": str(company),
                        "location": location, "text": text}
    return None


def _generic_body(soup) -> str:
    for tag in soup(NOISE_TAGS):
        tag.decompose()
    best, best_len = None, 0
    for selector in ("article", "main", "[role='main']"):
        for node in soup.select(selector):
            length = len(node.get_text(" ", strip=True))
            if length > best_len:
                best, best_len = node, length
    node = best if best_len > 300 else (soup.body or soup)
    return html_to_text(node)


def parse_html(html: str, url: str, site: str) -> dict:
    soup = BeautifulSoup(html, "html.parser")
    result = {"title": "", "company": "", "location": "", "text": ""}

    job = _jsonld_job(soup)
    if job and len(job["text"]) > 200:
        result.update(job)

    selectors = SELECTORS.get(site, {})
    if not result["title"]:
        result["title"] = _first_text(soup, selectors.get("title", []))
    if not result["company"]:
        result["company"] = _first_text(soup, selectors.get("company", []))
    if len(result["text"]) < 200:
        node = _first_node(soup, selectors.get("body", []))
        if node is not None:
            result["text"] = html_to_text(node)

    if len(result["text"]) < 200:
        result["text"] = _generic_body(BeautifulSoup(html, "html.parser"))
    if not result["title"]:
        og = soup.find("meta", property="og:title")
        result["title"] = (og.get("content", "") if og else "") or (soup.title.get_text(strip=True) if soup.title else "")
    return result


def _get(url: str) -> str:
    try:
        response = requests.get(url, headers=HEADERS, timeout=20, allow_redirects=True)
    except requests.RequestException as exc:
        raise VacancyError(f"Network error while opening the page: {exc}") from exc
    if response.status_code in (401, 403, 429, 999):
        raise VacancyError(f"The site blocked automatic access (HTTP {response.status_code}).")
    if response.status_code >= 400:
        raise VacancyError(f"The page returned HTTP {response.status_code}.")
    if not response.encoding or response.encoding.lower() == "iso-8859-1":
        response.encoding = "utf-8"
    return response.text


def _validate(parsed: dict, html: str) -> None:
    text = parsed["text"]
    wall = "authwall" in html.lower() or re.search(r"sign in to (view|see)|join linkedin", text[:400], re.I)
    if len(text) < 200 or (wall and len(text) < 800):
        raise VacancyError("Could not find the vacancy text on that page. It may require login or be "
                           "rendered with JavaScript.")


def fetch_vacancy(url: str) -> dict:
    site = detect_site(url)
    parsed, first_error = None, None

    if site == "linkedin":
        job_id = linkedin_job_id(url)
        if job_id:
            try:
                html = _get(f"https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/{job_id}")
                candidate = parse_html(html, url, site)
                _validate(candidate, html)
                parsed = candidate
            except VacancyError as exc:
                first_error = exc
    if parsed is None:
        try:
            html = _get(url)
            parsed = parse_html(html, url, site)
            _validate(parsed, html)
        except VacancyError as exc:
            hint = " Open the vacancy in your browser, copy its text and paste it into the chat instead."
            raise VacancyError(f"{first_error or exc}{hint}") from exc

    return {"source_type": SITE_LABELS[site], "url": url, "title": parsed["title"][:160],
            "company": parsed["company"][:120], "location": parsed["location"][:120],
            "text": parsed["text"][:MAX_CHARS]}


def split_sources(source: str) -> list[str]:
    """Keep description paragraphs together, including embedded application links."""
    parts = re.split(r"(?m)^[ \t]*(?:-{3,}|={3,}|\*{3,})[ \t]*\r?$", source.strip())
    result = []
    for part in parts:
        if not part.strip():
            continue
        urls = [m.group().rstrip(".,;") for m in URL_RE.finditer(part)]
        residue = URL_RE.sub("", part)
        if urls and not re.sub(r"[\s,;•\-\d.()\[\]]", "", residue):
            result.extend(urls)
            continue
        # Repeated explicit headers or standalone role titles after a blank line.
        headers = list(re.finditer(r"(?im)^(?:job title|job position|vacancy|position|role|вакансія|посада)\s*(?:#?\d+)?\s*[:–-]", part))
        if len(headers) > 1:
            cuts = [h.start() for h in headers[1:]]
        else:
            cuts = []
            for gap in re.finditer(r"\n\s*\n", part):
                title = part[gap.end():].split("\n", 1)[0].strip()
                if len(title) <= 95 and re.search(
                    r"(?i)\b(engineer|developer|designer|scientist|analyst|specialist|manager|architect|розробник|інженер)\b(?:\s+(?:at|@|[-–|])\s+.+)?$", title
                ):
                    cuts.append(gap.end())
        start = 0
        for end in cuts + [len(part)]:
            if end < len(part) and min(len(part[start:end].strip()), len(part[end:].strip())) < 80:
                continue
            result.append(part[start:end].strip())
            start = end
    if not result:
        raise VacancyError("Paste a job URL or description.")
    return result


def load_vacancy(source: str) -> dict:
    source = (source or "").strip()
    url = find_url(source)
    if url and (len(source) < 80 or len(source) <= len(url) + 45):
        return fetch_vacancy(url)
    text = clean_text(source)
    if len(text) < 80:
        raise VacancyError("That is too short to be a vacancy. Send a link or paste the full vacancy text.")
    return {"source_type": "pasted text", "url": "", "title": "", "company": "", "location": "",
            "text": text[:MAX_CHARS]}
