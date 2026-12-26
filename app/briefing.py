"""Scheduled vacancy checks and a private, evidence-based daily briefing."""
from collections import Counter
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
import logging
import re
from threading import Lock
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import requests
from pydantic import BaseModel, Field

from . import job_search, storage

try:
    KYIV = ZoneInfo("Europe/Kyiv")
except ZoneInfoNotFoundError:
    KYIV = None


BOARD = re.compile(r"https://(?:jobs\.dou\.ua/companies/[\w.-]+/vacancies/\d+|djinni\.co/jobs/\d+[-\w]*)/?")
_running = set()
_guard = Lock()
log = logging.getLogger("uvicorn.error")


class Request(BaseModel):
    session_id: str
    action: Literal["settings", "scan", "dismiss", "snooze", "restore"]
    hours: Literal[0, 6, 12, 24] = 0
    muted: list[Literal["jobs", "deadlines", "learning", "interviews", "projects", "closures", "coaching"]] = Field(default_factory=list)
    key: str = Field("", max_length=120)


def now():
    return int(datetime.now(timezone.utc).timestamp())


def today():
    return datetime.now(KYIV).date()


def canonical(url):
    return re.split("[?#]", url or "")[0].rstrip("/")


def identity(row):
    company = row.get("company") or ""
    title = " ".join((company + " " + (row.get("title") or "")).casefold().split())
    return sha256((title if company else canonical(row.get("url"))).encode()).hexdigest()[:24]


def signature(profile, prefs, version):
    return sha256(json.dumps([profile, prefs, version], sort_keys=True).encode()).hexdigest()


def eligible(row, prefs, profile):
    """Mirror the Discover filters after the board/category and portfolio pass."""
    if prefs.get("source") and row["source"] != prefs["source"]:
        return False
    if prefs.get("days") and row["date"] < (today() - timedelta(days=prefs["days"] - 1)).isoformat():
        return False
    unknown = prefs.get("unknown", True)
    salary = prefs.get("salary", profile.get("salary")) or 0
    if row["ceiling"] is None:
        if prefs.get("disclosed") or (salary and not unknown):
            return False
    elif row["ceiling"] < salary:
        return False
    years = prefs.get("years", 11)
    if profile.get("years") is not None:
        years = min(years, profile["years"])
    if years == 0 and not row["entry_level"]:
        return False
    if years < 11 and (not unknown if row["years"] is None else row["years"] > years):
        return False
    city = profile.get("city") if prefs.get("portfolio", True) and profile.get("city") else prefs.get("city", profile.get("city"))
    if city and not job_search.matches_city(row, job_search.city_key(city), profile.get("include_remote", False)):
        return False
    for key in ("formats", "employment", "english"):
        values = [row[key]] if key == "english" else row[key]
        if prefs.get(key) and not set(prefs[key]).intersection(values):
            return False
    if prefs.get("industry") and row["industry"] != prefs["industry"]:
        return False
    text = (row["title"] + " " + row["description"]).casefold()
    return (prefs.get("position", "").strip().casefold() in row["title"].casefold()
            and prefs.get("company", "").strip().casefold() in row["company"].casefold()
            and all(w in text for w in re.findall(r"[^\s,]+", prefs.get("words", "").casefold()))
            and not any(w in text for w in re.findall(r"[^\s,]+", prefs.get("exclude", "").casefold())))


def closed(url):
    # A missing feed item, a redirect or a failed request is not proof of closure.
    if not BOARD.fullmatch(url):
        return False
    try:
        with requests.get(url.rstrip("/") + "/", timeout=(3, 5), allow_redirects=False,
                          headers={"User-Agent": "CareerAssistant/1.0"}, stream=True) as r:
            if r.status_code in (404, 410):
                return True
            if r.status_code != 200:
                return False
            head = next(r.iter_content(160000), b"").decode("utf8", errors="ignore")
            return bool(re.search(r"(?:вакансія (?:закрита|неактивна)|вакансію закрито|"
                                  r"(?:this )?(?:vacancy|job) (?:is |has been )(?:closed|archived))", head, re.I))
    except requests.RequestException:
        return False


def scan(profile, projects, prefs, saved, previous, timestamp):
    portfolio = prefs.get("portfolio", True)
    category = prefs.get("portfolioCategory" if portfolio else "manualCategory") or None
    sample = {}
    result = job_search.discover(job_search.Search(category=category, portfolio=portfolio),
                                 profile, projects, sample=sample)
    feeds = [f for f in result["feeds"] if not prefs.get("source") or prefs["source"] == f["source"]]
    if not feeds:
        return dict(error="profile")
    if not any(feed["available"] for feed in feeds):
        return dict(error="offline")
    market = {}
    for row in sample.values():
        if not prefs.get("source") or row["source"] == prefs["source"]:
            market.setdefault(identity(row), row)
    counts = Counter()
    for row in market.values():
        counts.update(job_search.skills(row["title"] + " " + row["description"]))
    seen = {k: v for k, v in previous.get("seen", {}).items() if timestamp-v < 30*86400}
    known = {canonical(v.get("url")) for v in saved.values()}
    known_ids = {identity(v) for v in saved.values()}
    fresh = {}
    rows = [row for row in result["jobs"] if eligible(row, prefs, profile)
            and canonical(row["url"]) not in known and identity(row) not in known_ids]
    if not portfolio and rows:
        # Preserve manual search results even when the user has no matching evidence.
        evidence = job_search.portfolio_skills(profile, projects)
        if any(evidence.values()) or profile.get("role"):
            ranked = job_search.matching.rank(rows, evidence, profile, projects, job_search.skills)
            ranked_urls = {row["url"] for row in ranked}
            rows = sorted(ranked, key=lambda r: -r["rank"]) + [r for r in rows if r["url"] not in ranked_urls]
    for row in rows:
        key = identity(row)
        first = seen.setdefault(key, timestamp)
        if timestamp-first < 7*86400 and key not in fresh:
            fresh[key] = dict(id=key, first=first, title=row["title"], company=row["company"],
                              url=row["url"], source=row["source"], location=row["location"],
                              salary=row["salary"], rank=row["rank"] if "breakdown" in row else None,
                              matches=row["matches"][:8], date=row["date"])
    failed = {f["source"] for f in feeds if not f["available"]}
    if failed:
        for item in previous.get("fresh", []):
            if item["source"] in failed and timestamp-item["first"] < 7*86400:
                fresh.setdefault(item["id"], item)
    active = {canonical(url) for url in sample}
    check = [(key, canonical(v.get("url"))) for key, v in saved.items()
             if BOARD.fullmatch(canonical(v.get("url"))) and canonical(v["url"]) not in active]
    cursor = previous.get("cursor", 0) % max(1, len(check))
    unavailable = set(previous.get("closed", [])).intersection(key for key, _ in check)
    for key, url in (check[cursor:] + check[:cursor])[:3]:
        if closed(url):
            unavailable.add(key)
    return dict(last=timestamp, error="", failed=sorted(failed), seen=seen, closed=sorted(unavailable),
                cursor=cursor+3, fresh=list(fresh.values())[:60], portfolio=portfolio,
                sample=len(market), skills=counts.most_common(10),
                categories=sorted({feed["category"] for feed in feeds}))


def refresh(state, scheduled=False):
    with _guard:
        if id(state) in _running:
            return
        _running.add(id(state))
    try:
        with state.busy:
            stamp = now()
            prev = state.watch
            if scheduled and (not prev.get("hours") or prev.get("next", 0) > stamp):
                return
            profile, projects, prefs = state.profile, state.projects, state.preferences
            saved = {key: job["vacancy"] for key, job in state.jobs.items() if job["stage"] != "Closed"}
            version = state.version
        try:
            criteria = signature(profile, prefs, version)
            same = criteria == prev.get("criteria")
            data = scan(profile, projects, prefs, saved, prev if same else {}, stamp)
            if not data.get("error"):
                data["criteria"] = criteria
        except Exception:
            log.exception("Vacancy monitor check failed")
            data = dict(error="offline")
        with state.busy:
            if (profile, projects, prefs, version) != (state.profile, state.projects, state.preferences, state.version):
                return
            hours = state.watch.get("hours", 0)
            if scheduled and not hours:
                return
            state.watch = dict(state.watch, **data, next=stamp+hours*3600 if hours else 0)
            storage.save(state)
    finally:
        with _guard:
            _running.discard(id(state))


def change(state, request):
    if request.action == "scan":
        refresh(state)
        return
    with state.busy:
        watch = dict(state.watch)
        if request.action == "settings":
            hours = request.hours
            watch.update(hours=hours, muted=request.muted,
                         next=(watch.get("last", 0) + hours*3600) if hours else 0)
        elif request.action == "restore":
            watch["hidden"] = {}
        elif request.key:
            hidden = {k: v for k, v in watch.get("hidden", {}).items() if v > now()}
            hidden[request.key] = now() + (86400 if request.action == "snooze" else 90*86400)
            watch["hidden"] = dict(list(hidden.items())[-500:])
        state.watch = watch
        storage.save(state)


def view(state):
    watch = state.watch
    stamp = now()
    day = today()
    week = (day + timedelta(days=6)).isoformat()
    items = []
    hidden = {k for k, expiry in watch.get("hidden", {}).items() if expiry > stamp}

    def add(kind, key, **data):
        if kind not in watch.get("muted", []) and key not in hidden:
            items.append(dict(kind=kind, key=key, **data))

    gaps = Counter()
    saved = set()
    due = interviews = 0
    for key, job in sorted(state.jobs.items(), key=lambda pair:
                           pair[1].get("tracking", {}).get("interview_date") or "9999"):
        v = job["vacancy"]
        saved.add(canonical(v.get("url")))
        if job["stage"] == "Closed":
            continue
        role = dict(job=key, title=v["title"], company=v.get("company", ""))
        when = job.get("tracking", {}).get("interview_date")
        if when and day.isoformat() <= when <= week:
            interviews += 1
            add("deadlines", f"interview:{key}:{when}", label="Upcoming interview", date=when, **role)
        reminder = job.get("reminder")
        if reminder and reminder <= day.isoformat():
            due += 1
            add("deadlines", f"due:{key}:{reminder}", label="Follow up", date=reminder, **role)
        if key in watch.get("closed", []):
            add("closures", f"closed:{key}", label="Listing unavailable", **role)
            continue
        gaps.update({i["skill"] for i in (job.get("report") or {}).get("items", [])
                     if i.get("verdict") != "match"})
    # Recommend one checked, unsent opportunity with concrete evidence.
    opportunities = []
    for key, job in state.jobs.items():
        report = job.get("report") or {}
        if (job["stage"] != "Saved" or job.get("applied") or key in watch.get("closed", [])
                or job.get("draft_id") or job.get("resume") or report.get("score", 0) < 70):
            continue
        skills = [item["skill"] for item in report.get("items", []) if item.get("verdict") == "match"]
        if skills:
            opportunities.append((report["score"], key, skills))
    if opportunities:
        score, key, skills = max(opportunities, key=lambda entry: entry[0])
        vacancy = state.jobs[key]["vacancy"]
        add("coaching", f"ready:{key}:{score}", label="Strong saved match", job=key,
            title=vacancy["title"], company=vacancy.get("company"), score=score, evidence=skills[:4])

    scores = {}
    recent = {}
    for answer in state.history[-30:]:
        topic = (answer.get("topic") or answer.get("category") or "").strip()
        if topic:
            recent.setdefault((topic.casefold(), answer.get("track") or "technical"), []).append(answer)
    recurring = set()
    for (name, track), attempts in recent.items():
        window = attempts[-3:]
        weak = [a for a in window if a["score"] < 7]
        if len(weak) < 2 or window[-1]["score"] >= 7:
            continue
        topic = window[-1].get("topic") or window[-1]["category"]
        recurring.add(name)
        missing = Counter()
        for answer in weak:
            missing.update({point.strip() for point in answer.get("missing") or []
                            if isinstance(point, str) and point.strip()})
        repeated = sorted(point for point, n in missing.items() if n >= 2)
        add("interviews", f"practice:{track}:{name[:55]}", label="Recurring weak topic",
            title=topic, topic=topic, track=track, scores=[a["score"] for a in window],
            below=len(weak), repeated=repeated[:2], project=window[-1].get("project") or "",
            role=window[-1].get("job") or "")
    for answer in state.history:
        if answer.get("topic"):
            scores.setdefault(answer["topic"], []).append(answer["score"])
    for topic, values in scores.items():
        if topic.casefold() not in recurring and len(values) >= 2 and values[-1] < values[-2]:
            add("interviews", f"score:{topic[:80]}:{len(values)}", label="Score decreased",
                topic=topic, title=topic, before=values[-2], score=values[-1])
    unfinished = [lesson["topic"] for lesson in state.learning_plan or []
                  if len(state.practice.get(lesson["topic"], {}).get("checks", [])) < 3]
    for skill, count in gaps.most_common(4):
        if len(state.practice.get(skill, {}).get("checks", [])) >= 3:
            continue
        add("learning", f"gap:{skill[:80]}:{count}", label="Evidence gap", title=skill,
            topic=skill, count=count, station=skill in unfinished)
    if unfinished and unfinished[0] not in gaps:
        add("learning", "study:"+unfinished[0][:80], label="Continue learning",
            title=unfinished[0], topic=unfinished[0], station=True)
    for project in state.projects:
        checks = project.get("checks") or {}
        missing = [skill for skill in gaps if checks.get(skill) is False]
        if missing:
            add("projects", "project:"+identity(dict(company="GitHub", title=project["name"])),
                label="Strengthen project evidence", title=project["name"], skills=missing,
                url=project["url"])
    stale = bool(watch.get("criteria") and watch["criteria"] != signature(state.profile, state.preferences, state.version))
    saved_ids = {identity(j["vacancy"]) for j in state.jobs.values()}
    for item in sorted(watch.get("fresh", []), key=lambda row: -(row.get("rank") or 0)):
        if not stale and item["id"] not in saved_ids and canonical(item["url"]) not in saved and stamp-item["first"] < 7*86400:
            add("jobs", "match:"+item["id"], label="New match", **item)
    return dict(items=items, due=due, interviews=interviews, lessons=len(unfinished),
                matches=sum(i["kind"] == "jobs" for i in items), hidden=len(hidden),
                checking=id(state) in _running, date=day.isoformat(), stale=stale,
                hours=watch.get("hours", 0), muted=watch.get("muted", []),
                **{k: watch[k] for k in ("next", "last", "error", "failed", "categories",
                                         "sample", "skills", "portfolio") if k in watch})
