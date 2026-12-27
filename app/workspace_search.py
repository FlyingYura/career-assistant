"""Account-local search. Keep private text and vectors out of the public listing cache."""
import os
import re
from collections import Counter
from hashlib import sha256
from threading import Lock

from . import matching

# Also available on native installs without the Docker embedding model.
CONCEPTS = (
    ("containerization", "containerisation", "containers", "docker", "podman"),
    ("orchestration", "kubernetes", "k8s"),
    ("machine learning", "ml", "scikit-learn", "pytorch", "tensorflow"),
    ("artificial intelligence", "ai", "machine learning"),
    ("natural language processing", "nlp", "transformers"),
    ("relational databases", "sql", "postgresql", "postgres", "mysql"),
    ("continuous integration", "ci/cd", "github actions", "jenkins"),
    ("dotnet", ".net", "asp.net", "c#"),
    ("javascript", "js", "node.js"),
    ("front end", "frontend", "front-end", "react", "vue"),
    ("back end", "backend", "back-end", "fastapi", "django"),
)


def records(state):
    for key, j in state.jobs.items():
        v = j["vacancy"]
        yield "job:" + key, " ".join(filter(None, [v["title"], v.get("company"), j.get("notes"), v.get("text")])), None
        if j.get("resume"):
            yield "doc:" + key, j["resume"], None
        for lesson in j.get("plan") or []:
            yield f"lesson:{key}:{lesson['topic']}", lesson["topic"] + " " + lesson.get("assignment", ""), None
    if state.base_resume.get("resume"):
        yield "doc:base", state.base_resume["resume"], None
    for index, letter in enumerate(state.letters):
        yield f"letter:{index}", letter["text"], None
    for index, h in enumerate(state.history):
        yield f"answer:{index}", " ".join(filter(None, [h["question"], h.get("answer"), h.get("feedback")])), None
    for p in state.projects:
        yield "repo:" + p["url"], " ".join([p["name"], p.get("summary") or "",
                                              *(i["label"] for i in p.get("skills", []) if i["level"] >= 4)]), None
    positions = Counter()
    for m in state.transcript:
        key = "chat:" + m["thread"]
        flow = m.get("flow", {})
        yield key, "\n".join([m["text"], *flow.get("summary", []), flow.get("letter", {}).get("text", "")]), positions[key]
        positions[key] += 1


def excerpt(body, offset):
    start = max(0, offset - 65)
    return ("…" if start else "") + body[start:start+220].strip() + ("…" if len(body) > start+220 else "")


# Bounded process memory, digest keys only. Queries are never cached.
_vectors = {}
_lock = Lock()


def related(query, candidates):
    if len(query) < 4 or not candidates or os.getenv("CAREER_MINILM") != "1":
        return []
    if not _lock.acquire(blocking=False):
        return []
    try:
        bodies = [body[:640] for _, body, _ in candidates]
        keys = [sha256(body.encode()).digest() for body in bodies]
        fresh = {key: body for key, body in zip(keys, bodies) if key not in _vectors}
        needle, *vectors = matching.encode([query, *fresh.values()])
        _vectors.update(zip(fresh, vectors))
        scores = [sum(x*y for x, y in zip(needle, _vectors[key])) for key in keys]
        while len(_vectors) > 1000:
            _vectors.pop(next(iter(_vectors)))
        return sorted(((score, row) for score, row in zip(scores, candidates) if score >= .48),
                      key=lambda pair: -pair[0])[:8]
    except Exception:
        return []
    finally:
        _lock.release()


def search(state, query):
    query = query.strip().casefold()[:200]
    if not query:
        return {}
    terms = query.split()
    aliases = [term for group in CONCEPTS if query in group for term in group if term != query]
    pattern = re.compile(r"(?<!\w)(?:" + "|".join(map(re.escape, aliases)) + r")(?!\w)") if aliases else None
    hits, candidates = {}, []
    for key, body, index in records(state):
        text = body.casefold()
        if all(term in text for term in terms):
            hits[key] = dict(snippet=excerpt(body, text.index(terms[0])), message=index, related=False)
        elif pattern and (match := pattern.search(text)):
            hits.setdefault(key, dict(snippet=excerpt(body, match.start()), message=index, related=True))
        elif key not in hits and len(body) > 10:
            candidates.append((key, body, index))
    # Keep embedding latency bounded on long histories. Literal matching covers every record.
    for _, (key, body, index) in related(query, [row for row in candidates if row[0] not in hits][:96]):
        hits.setdefault(key, dict(snippet=excerpt(body, 0), message=index, related=True))
    return hits
