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
    category: str | None = None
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


def listing_fields(metadata, body, remote, employment=None):
    formats = ["Remote"] if remote else []
    if re.search(r"hybrid|гібрид", metadata, re.I):
        formats.append("Hybrid")
    if re.search(r"\boffice\b|офіс", metadata, re.I):
        formats.append("Office")
    kinds = {"FULL_TIME": "Full-time", "PART_TIME": "Part-time", "CONTRACTOR": "Contract",
             "INTERN": "Internship", "TEMPORARY": "Temporary"}
    codes = [employment] if isinstance(employment, str) else employment or []
    types = [kinds[k] for k in kinds if k in codes]
    if not types:
        for label, pattern in (("Full-time", r"full[- ]time|повна зайнятість"),
                               ("Part-time", r"part[- ]time|часткова зайнятість"),
                               ("Internship", r"internship|стажування")):
            if re.search(pattern, body, re.I):
                types.append(label)
    level = re.search(r"(?:англійська|english)(?:\s+level)?\s*[-:–—]?\s*(A[12]|B[12]|C[12]|немає|none)\b",
                      metadata or "", re.I)
    if not level:
        level = re.search(r"(?:english|англійська)(?:\s+level)?\s*[-:–—]?\s*([ABC][12])\b"
                          r"|\b([ABC][12])\+?\s+english\b", body, re.I)
    english = next((v.upper() for v in level.groups() if v), "") if level else ""
    if not english:
        normalized = body.lower().replace("-", " ")
        for phrase, code in (("upper intermediate", "B2"), ("pre intermediate", "A2"),
                             ("intermediate", "B1"), ("advanced", "C1")):
            if f"{phrase} english" in normalized or f"english {phrase}" in normalized:
                english = code
                break
    return dict(formats=formats, employment=types, english="None" if english in ("НЕМАЄ", "NONE") else english)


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
        remote = bool(re.search("віддалено|remote", location, re.I))
        cities = [part.strip() for part in location.split(",") if part.strip() and not
                  re.search("віддалено|remote|за кордоном|гібрид|україна|worldwide", part, re.I)]
        yield dict(url=item.findtext("link", "").split("?")[0], title=title, company=company,
                   location=location, remote=remote, cities=cities, industry="",
                   **listing_fields(location + " " + title, body, remote),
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
            metadata = card.select_one(".text-gray-800") if card else None
            locations = item.get("jobLocation") or []
            cities = []
            for place in locations if isinstance(locations, list) else [locations]:
                if not isinstance(place, dict):
                    continue
                locality = (place.get("address") or {}).get("addressLocality") or []
                for city in locality if isinstance(locality, list) else [locality]:
                    if isinstance(city, str) and city and city not in cities:
                        cities.append(city)
            location = loc.get_text(strip=True) if loc else ""
            location = ", ".join(filter(None, [location] + [c for c in cities if c not in location]))
            remote = item.get("jobLocationType") == "TELECOMMUTE"
            body = item.get("description") or ""
            industry = item.get("industry") or ""
            if not isinstance(industry, str) or SKIP.search(industry) or industry.lower() == "adult":
                continue
            pay = item.get("baseSalary") or {}
            value = pay.get("value") or {}
            low = high = None
            if pay.get("currency") == "USD" and value.get("unitText") == "MONTH":
                low, high = value.get("minValue"), value.get("maxValue")
            months = (item.get("experienceRequirements") or {}).get("monthsOfExperience")
            yield dict(url=item["url"].split("?")[0], title=item["title"],
                       company=item["hiringOrganization"]["name"], location=location, cities=cities,
                       remote=remote, industry=industry.replace("_", " ").capitalize(),
                       **listing_fields(metadata.get_text(" ", strip=True) if metadata else "", body,
                                        remote, item.get("employmentType")),
                       salary=("$%s–%s" % (low, high) if low and high else "≤ $%s" % high if high else "$%s+" % low if low else ""),
                       ceiling=high or low, years=months / 12 if months is not None else None,
                       description=body, date=item.get("datePosted", "")[:10])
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
    categories = [query.category or "AI/ML"]
    if query.portfolio and not known:
        categories = []
    elif query.portfolio and query.category is None:
        weights = {key: len(known.intersection(tags.split("|"))) for key, (_, tags) in CATEGORIES.items()}
        categories = [k for k in sorted(weights, key=weights.get, reverse=True) if weights[k]][:2]
        if not categories:
            categories = ["AI/ML"]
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
