"""Only predefined categories are sent to the public job boards."""
import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from functools import lru_cache
from time import monotonic
from urllib.parse import urlencode
from xml.etree import ElementTree

import requests
from bs4 import BeautifulSoup
from pydantic import BaseModel

from . import analysis, config, github_import

CATEGORIES = {
    "AI/ML": ("ML AI", "Machine Learning|Deep Learning|PyTorch|TensorFlow|Keras|Computer Vision|NLP|LLM|RAG|LangChain|Hugging Face|MLOps"),
    "Python": ("Python", "Python|FastAPI|Django|Flask"),
    "Data Science": ("Data Science", "Pandas|NumPy|scikit-learn|Statistics|Data analysis|Data visualization"),
    "Data Engineer": ("Data Engineer", "SQL|Airflow|Spark"),
    "Front End": ("JavaScript", "React|JavaScript|TypeScript|HTML/CSS"),
    "Node.js": ("Node.js", "Node.js"),
    "DevOps": ("DevOps", "Kubernetes|CI/CD|AWS|Azure|GCP|Linux|Docker"),
    "Java": ("Java", "Java"),
    ".NET": (".NET", "C#|.NET"),
    "Golang": ("Golang", "Go"),
    **{key: (key, key) for key in ("QA", "Design", "Android", "PHP", "C++", "Rust", "Flutter", "Ruby", "Project Manager", "Product Manager")},
}
DOU = "https://jobs.dou.ua/vacancies/"
DJINNI = "https://djinni.co/jobs/"
POOL = ThreadPoolExecutor(max_workers=4)
SKIP = re.compile(r"\b(?:igaming|gambling|casino|betting|sportsbook|казино|букмекер\w*|vaping|tobacco)\b", re.I)
YEARS = re.compile(r"(?<![\d.,])(\d{1,2}(?:[.,]\d)?)(?:\s*[-–]\s*\d+)?\+?\s*(?:years?|yrs?|років|роки|рік)\+?\s+(?:of\s+)?(?:\w+\s+){0,3}(?:experience|досвіду)", re.I)


class Search(BaseModel):
    category: str = "AI/ML"
    portfolio: bool = False


def experience(text):
    match = YEARS.search(text)
    if not match:
        match = re.search(r"\b(?:досвід\w*|experience)\s*(?:роботи\s*)?(?:від|[:–-])?\s*(\d{1,2})\+?\s*(?:років|роки|рік|years?)", text, re.I)
    if match:
        return float(match[1].replace(",", "."))
    if re.search(r"без досвіду|no experience (?:needed|required)", text, re.I):
        return 0
    return None


def dou_jobs(content):
    root = ElementTree.fromstring(content)
    if root.find("channel") is None:
        raise ValueError("Invalid RSS")
    for item in root.findall("channel/item")[:30]:
        title, _, meta = item.findtext("title", "").rpartition(" в ")
        company, _, location = meta.partition(", ")
        if not title:
            title, company = company, ""
        salary = re.match(r"(?:(?:від|до) )?\$(\d+)(?:[-–]\$?(\d+))?", location)
        if salary:
            location = location[salary.end():].lstrip(", ")
        body = BeautifulSoup(item.findtext("description", ""), "html.parser").get_text(" ", strip=True)
        yield dict(url=item.findtext("link", "").split("?")[0], title=title, company=company,
                   location=location, remote=bool(re.search("віддалено|remote", location, re.I)),
                   salary=salary[0] if salary else "", ceiling=int(salary[2] or salary[1]) if salary else None,
                   years=experience(body), description=body, date=parsedate_to_datetime(item.findtext("pubDate")).date().isoformat())


def djinni_jobs(content):
    soup = BeautifulSoup(content, "html.parser", from_encoding="utf-8")
    cards = {card.get("id"): card for card in soup.select(".job-item")}
    for script in soup.select('script[type="application/ld+json"]'):
        entries = json.loads(script.string or "[]")
        if not isinstance(entries, list):
            continue
        for item in entries[:30]:
            if item.get("@type") != "JobPosting":
                continue
            if item.get("validThrough", "9999")[:10] < datetime.now(timezone.utc).date().isoformat():
                continue
            card = cards.get(f"job-item-{item.get('identifier')}")
            loc = card.select_one(".location-text") if card else None
            pay = item.get("baseSalary") or {}
            value = pay.get("value") or {}
            low = high = None
            if pay.get("currency") == "USD" and value.get("unitText") == "MONTH":
                low, high = value.get("minValue"), value.get("maxValue")
            months = (item.get("experienceRequirements") or {}).get("monthsOfExperience")
            yield dict(url=item["url"].split("?")[0], title=item["title"],
                       company=item["hiringOrganization"]["name"], location=loc.get_text(strip=True) if loc else "",
                       remote=item.get("jobLocationType") == "TELECOMMUTE",
                       salary=("$%s–%s" % (low, high) if low and high else "≤ $%s" % high if high else "$%s+" % low if low else ""),
                       ceiling=high or low, years=months / 12 if months is not None else None,
                       description=item.get("description", ""), date=item.get("datePosted", "")[:10])
        if not entries or any(i.get("@type") == "JobPosting" for i in entries):
            return
    raise ValueError("Missing job feed")


def urls(source, category):
    if source == "DOU":
        query = "?" + urlencode({"category": category})
        return DOU + query, DOU + "feeds/" + query
    url = DJINNI + "?" + urlencode({"primary_keyword": CATEGORIES[category][0]})
    return url, url


@lru_cache(maxsize=48)
def fetch(source, category, window):
    _, endpoint = urls(source, category)
    with requests.get(endpoint, headers={"User-Agent": "CareerAssistant/1.0"}, timeout=(4, 8),
                      allow_redirects=False, stream=True) as response:
        response.raise_for_status()
        data = bytearray()
        for chunk in response.iter_content(65536):
            data.extend(chunk)
            if len(data) > 4_000_000:
                raise ValueError("Feed too large")
    parser = dou_jobs if source == "DOU" else djinni_jobs
    pattern = (r"https://jobs\.dou\.ua/companies/[\w.-]+/vacancies/\d+/" if source == "DOU"
               else r"https://djinni\.co/jobs/\d+[-\w]*/")
    jobs = []
    for row in parser(bytes(data)):
        if not re.fullmatch(pattern, row["url"]):
            continue
        row["description"] = " ".join(row["description"].split())[:12000]
        if not SKIP.search(" ".join([row["title"], row["company"], row["description"]])):
            jobs.append(dict(row, source=source))
    return jobs


def skills(text):
    found = set(analysis.scan_keywords(text)) - {"Git"}
    for name in ("QA", "Design", "Android", "Flutter", "Ruby", "Project Manager", "Product Manager", ".NET"):
        if re.search(r"(?<!\w)" + re.escape(name) + r"(?!\w)", text, re.I):
            found.add(name)
    if re.search(r"\bAI\b|artificial intelligence", text, re.I):
        found.add("Machine Learning")
    return found


def profile():
    path = config.kb_dir() / "candidate" / github_import.OUTPUT_NAME
    github = path.read_text(encoding="utf8", errors="ignore") if path.is_file() else ""

    def extract(text):
        lines = re.sub(r"https?://\S+", "", text).splitlines()
        return skills("\n".join(line for line in lines if not analysis.uncertain(
            re.sub(r"\b(machine|deep) learning\b", "ML", line, flags=re.I), {})))

    return {"resume": sorted(extract(analysis._resume_text())), "github": sorted(extract(github))}


def discover(query):
    evidence = profile() if query.portfolio else {}
    known = set().union(*evidence.values())
    categories = [query.category]
    if query.portfolio:
        weights = {key: len(known.intersection(tags.split("|"))) for key, (_, tags) in CATEGORIES.items()}
        categories = [k for k in sorted(weights, key=weights.get, reverse=True) if weights[k]][:2]
        if known and not categories:
            categories = [query.category]
    window = int(monotonic() // 300)
    tasks = {(source, cat): POOL.submit(fetch, source, cat, window)
             for cat in categories for source in ("DOU", "Djinni")}
    results, feeds = {}, []
    for (source, cat), future in tasks.items():
        feed = dict(source=source, category=cat, url=urls(source, cat)[0], available=True)
        feeds.append(feed)
        try:
            rows = future.result()
        except (requests.RequestException, ValueError, TypeError, KeyError, AttributeError, ElementTree.ParseError):
            feed["available"] = False
            continue
        for row in rows:
            if row["url"] in results:
                continue
            title = skills(row["title"]) & known if known else set()
            hits = (skills(row["description"]) & known) | title if known else set()
            if known and not hits:
                continue
            results[row["url"]] = dict(row, matches=sorted(hits), rank=len(hits) + 2 * len(title))
    return dict(categories=list(CATEGORIES), feeds=feeds, profile=evidence,
                jobs=sorted(results.values(), key=lambda j: (j["rank"], j["date"]), reverse=True))
