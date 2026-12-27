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

from . import analysis, config, github_import, matching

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
DURATION = re.compile(
    r"(?<![\d.,])(\d{1,2}(?:[.,]\d)?)(?:\s*(?:[-–—]|to|до)\s*\d+(?:[.,]\d)?)?"
    r"\s*\+?\s*(years?|yrs?|yoe|років|роки|рік|року|months?|місяц(?:і|ів|я)|місяць)\b\+?", re.I)
NO_EXPERIENCE = re.compile(
    r"без (?:комерційного )?досвіду|досвід не (?:потрібен|обов'язковий)|"
    r"no (?:prior |previous |professional |commercial )*experience (?:is )?(?:needed|required|necessary)", re.I)
ADVANCED = re.compile(
    r"\b(?:lead(?![\s-]+gen(?:eration)?\b)|team[\s-]?lead|techlead|senior|sr|middle|mid(?:dle)?[- ]?level|mid|"
    r"principal|staff|head|director|architect|chief|vp|керівник\w*|старши[йя]|сеньйор|мідл|тімлід)\b", re.I)
ENTRY = re.compile(
    r"\b(?:intern(?:ship)?|trainee|jr|junior|entry[- ]level|(?:new |fresh )?graduate|"
    r"стажер\w*|стажуванн\w*|джуніор|початків\w*|молодши[йя])\b", re.I)


class Search(BaseModel):
    session_id: str = "default"
    category: str | None = None
    portfolio: bool = False


def experience(text, *, metadata=False):
    """Read minimum requirements, ignoring company ages and internship lengths."""
    minimums = []
    numbers = ("one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten")
    text = re.sub(r"\b(" + "|".join(numbers) + r")(?=\s+(?:years?|months?)\b)",
                  lambda m: str(numbers.index(m[0].lower()) + 1), text, flags=re.I)
    for match in DURATION.finditer(text):
        before = text[max(0, match.start()-65):match.start()].lower()
        after = text[match.end():match.end()+85].lower()
        if re.match(r"\s*(?:ago|on the market|in business|на ринку|тому)\b", after):
            continue
        if (re.search(r"(?:experience|досвід\w*|required|minimum|at least|мінімум|від)\b[^.!?;]{0,40}$", before)
                or re.match(r"['’]?\s*(?:(?:of\s+)?(?:[\w.+#/-]+\s+){0,5}(?:experience|досвід\w*)"
                            r"|(?:in|with|as|working|working with|using|роботи|у|з)\s)", after)
                or metadata or match[2].lower() == "yoe" or "+" in match[0]):
            value = float(match[1].replace(",", "."))
            minimums.append(value / 12 if match[2].lower().startswith(("month", "міся")) else value)
    return max(minimums, default=0 if NO_EXPERIENCE.search(text) else None)


def experience_fields(row):
    """Merge structured and written requirements without modifying cached feed rows."""
    title, body = row["title"], row["description"]
    values = (row.get("years"), experience(title, metadata=True), experience(body))
    years = max((v for v in values if v is not None), default=None)
    beginner = ENTRY.search(title) or re.search(
        r"\b(?:entry[- ]level|open to beginners|готові взяти студента)\b", body, re.I)
    experienced = ADVANCED.search(title) or re.search(
        r"\b(?:(?:several|multiple|a few)\s+years (?:of )?(?:\w+ ){0,3}experience|"
        r"кілька років досвіду|(?:looking for|seeking|шукаємо) (?:an? )?(?:senior|middle|lead|experienced)\b)",
        body, re.I)
    entry = not experienced and (years == 0 or (years is None and bool(beginner)))
    return dict(years=years, entry_level=entry)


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
            body = BeautifulSoup(item.get("description") or "", "html.parser").get_text(" ", strip=True)
            industry = item.get("industry") or ""
            if not isinstance(industry, str) or SKIP.search(industry) or industry.lower() == "adult":
                continue
            pay = item.get("baseSalary") or {}
            value = pay.get("value") or {}
            low = high = None
            if pay.get("currency") == "USD" and value.get("unitText") == "MONTH":
                low, high = value.get("minValue"), value.get("maxValue")
            requirements = item.get("experienceRequirements") or {}
            months = requirements.get("monthsOfExperience") if isinstance(requirements, dict) else None
            meta = metadata.get_text(" ", strip=True) if metadata else ""
            durations = [experience(meta, metadata=True)]
            if isinstance(requirements, str):
                durations.append(experience(requirements, metadata=True))
            if months is not None:
                durations.append(float(months) / 12)
            yield dict(url=item["url"].split("?")[0], title=item["title"],
                       company=item["hiringOrganization"]["name"], location=location, cities=cities,
                       remote=remote, industry=industry.replace("_", " ").capitalize(),
                       **listing_fields(meta, body, remote, item.get("employmentType")),
                       salary=("$%s–%s" % (low, high) if low and high else "≤ $%s" % high if high else "$%s+" % low if low else ""),
                       ceiling=high or low, years=max((n for n in durations if n is not None), default=None),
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


def portfolio_skills(person, projects):
    evidence = profile()
    manual = {s.strip() for s in person.get("skills", "").split(",") if s.strip()}
    evidence["manual"] = sorted(set().union(*(skills(s) or {s} for s in manual)))
    repo_labels = set()
    if any("skills" in p for p in projects):
        evidence["github"] = []
    for project in projects:
        if "skills" in project:
            repo_labels.update(s["label"] for s in project["skills"] if s["level"] >= 4
                               or s["sources"][0]["kind"] in ("configuration", "tests"))
        else:
            repo_labels.update(s["label"] for s in project.get("signals", []))
            repo_labels.update(lang for lang in project.get("languages", {}) if lang != "Jupyter")
    if not (config.kb_dir() / "candidate" / github_import.OUTPUT_NAME).is_file():
        repo_labels.clear()
    evidence["github"] = sorted(set(evidence["github"]) | repo_labels)
    return evidence


CITY_NAMES = """kyiv kiev київ киев
lviv львів львов
kharkiv kharkov харків харьков
dnipro дніпро днепр
odesa odessa одеса одесса
vinnytsia vinnitsa вінниця
ivano-frankivsk івано-франківськ
chernivtsi чернівці
ternopil тернопіль
lutsk луцьк
rivne рівне
uzhhorod ужгород
zhytomyr житомир
cherkasy черкаси
khmelnytskyi хмельницький
zaporizhzhia запоріжжя
poltava полтава
mykolaiv миколаїв
warsaw warszawa варшава
krakow kraków краків
wroclaw wrocław вроцлав
prague praha прага
""".splitlines()
CITY_ALIASES = {name: group.split()[0] for group in CITY_NAMES for name in group.split()}


def city_key(value):
    name = value.partition("(")[0].strip().casefold()
    return CITY_ALIASES.get(name, name)


def matches_city(row, preferred, include_remote):
    if not preferred or (include_remote and row.get("remote")):
        return True
    return any(city_key(city) == preferred for city in row.get("cities", []))


def discover(query, person=None, projects=(), *, sample=None):
    person = person or {}
    evidence = portfolio_skills(person, projects) if query.portfolio else {}
    known = set().union(*evidence.values())
    categories = [query.category or "AI/ML"]
    target = person.get("role", "")
    if query.portfolio and not known and not target:
        categories = []
    elif query.portfolio and query.category is None:
        desired = skills(target)
        weights = {key: len(known.intersection(tags.split("|"))) +
                   100 * (key.lower() in target.lower() or bool(desired.intersection(tags.split("|"))))
                   for key, (_, tags) in CATEGORIES.items()}
        categories = [k for k in sorted(weights, key=weights.get, reverse=True) if weights[k]][:2]
        if not categories:
            categories = ["AI/ML"]
    window = int(monotonic() // 300)
    tasks = {(source, cat): POOL.submit(fetch, source, cat, window)
             for cat in categories for source in ("DOU", "Djinni")}
    preferred = city_key(person.get("city", "")) if query.portfolio else ""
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
            if sample is not None:
                sample[row["url"]] = row
            if not matches_city(row, preferred, person.get("include_remote", False)):
                continue
            criteria = experience_fields(row)
            limit = person.get("years") if query.portfolio else None
            if limit is not None:
                if limit == 0 and not criteria["entry_level"]:
                    continue
                if criteria["years"] is not None and criteria["years"] > limit:
                    continue
            results[row["url"]] = dict(row, matches=[], rank=0, **criteria)
    jobs = list(results.values())
    if query.portfolio:
        def scan(body):
            extra = {s for s in evidence["manual"] if re.search(
                r"(?<!\w)" + re.escape(s) + r"(?!\w)", body, re.I)}
            return skills(body) | extra
        jobs = matching.rank(jobs, evidence, person, projects if evidence["github"] else (), scan)
    return dict(categories=list(CATEGORIES), feeds=feeds, profile=evidence,
                jobs=sorted(jobs, key=lambda j: (j["rank"], len(j["matches"]), j["date"]), reverse=True))
