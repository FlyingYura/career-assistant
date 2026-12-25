"""Local vacancy similarity. Only public listing vectors may enter the shared cache."""
import hashlib
import json
import logging
import os
from functools import lru_cache
from threading import Lock

from sqlalchemy import text

from . import config

LEVELS = ["None", "A1", "A2", "B1", "B2", "C1", "C2"]
_model_lock = Lock()


@lru_cache(maxsize=1)
def model():
    from chromadb.utils.embedding_functions import DefaultEmbeddingFunction
    return DefaultEmbeddingFunction()


def encode(inputs):
    with _model_lock:
        return [v.tolist() for v in model()(inputs)]


def similarities(candidate, listings):
    """MiniLM vectors are normalized. Use cosine in Postgres or a native dot product."""
    if not candidate or not listings or os.getenv("CAREER_MINILM") != "1":
        return {}
    if not config.USE_POSTGRES:
        profile, *vectors = encode([candidate, *listings.values()])
        return {url: sum(x*y for x, y in zip(profile, vector))
                for url, vector in zip(listings, vectors)}

    from .postgres import engine
    hashes = {url: hashlib.sha256(("minilm-v1:" + body).encode()).hexdigest()
              for url, body in listings.items()}
    bodies = {hashes[url]: body for url, body in listings.items()}
    with engine().connect() as db:
        cached = set(db.scalars(text("SELECT digest FROM vacancy_embeddings WHERE digest = ANY(:ids)"),
                                {"ids": list(bodies)}))
    missing = sorted(bodies.keys() - cached)
    profile, *vectors = encode([candidate, *(bodies[k] for k in missing)])
    with engine().begin() as db:
        if missing:
            db.execute(text("""INSERT INTO vacancy_embeddings (digest, embedding)
                VALUES (:digest, CAST(:embedding AS vector)) ON CONFLICT DO NOTHING"""),
                [{"digest": k, "embedding": json.dumps(v)} for k, v in zip(missing, vectors)])
        scores = dict(db.execute(text("""SELECT digest, 1 - (embedding <=> CAST(:candidate AS vector))
            FROM vacancy_embeddings WHERE digest = ANY(:ids)"""),
            {"candidate": json.dumps(profile), "ids": list(bodies)}).all())
        db.execute(text("DELETE FROM vacancy_embeddings WHERE created_at < now() - interval '7 days'"))
    return {url: scores[k] for url, k in hashes.items() if k in scores}


def rank(rows, evidence, profile, projects, scan):
    known = set().union(*evidence.values())
    role = profile.get("role", "")
    context = " ".join([role[:100], ", ".join(sorted(known))[:300],
                        profile.get("goals", "")[:140], profile.get("education", "")[:100],
                        *(p.get("summary", "")[:180] for p in projects)])
    listings = {j["url"]: j["title"] + " " + j["description"][:650] for j in rows}
    try:
        semantic = similarities(context.strip(), listings)
    except Exception:
        logging.getLogger("uvicorn.error").warning("Semantic lookup unavailable, using skill matching")
        semantic = {}
    results = []
    for job in rows:
        title = scan(job["title"])
        tags = title | scan(job["description"])
        hits = known & tags
        similarity = max(0, min(1, semantic.get(job["url"], 0)))
        words = set(role.lower().split())
        shared = words.intersection(job["title"].lower().split())
        if not hits and similarity < 0.35 and not (words and shared == words):
            continue
        parts = {}

        def include(name, value, weight):
            parts[name] = dict(score=round(100 * value), weight=weight)

        if tags and known:
            include("Skills", (len(hits) + len(title & hits)) / (len(tags) + len(title)), 35)
        if job["url"] in semantic:
            include("Portfolio relevance", similarity, 25)
        elif evidence.get("github") and tags:
            include("Project overlap", len(tags.intersection(evidence["github"])) / len(tags), 25)
        years = job.get("years")
        if years is not None and profile.get("years") is not None:
            include("Experience", min(1, profile["years"] / years) if years > 0 else 1, 20)
        english = job.get("english")
        if english in LEVELS and profile.get("english") in LEVELS:
            gap = LEVELS.index(english) - LEVELS.index(profile["english"])
            include("English level", max(0, min(1, 1 - gap / 3)), 10)
        if words:
            include("Target role", len(shared) / len(words), 10)
        score = round(sum(p["weight"] * p["score"] for p in parts.values()) /
                      sum(p["weight"] for p in parts.values()))
        results.append(dict(job, matches=sorted(hits), gaps=sorted(tags - known),
                            breakdown=parts, rank=score))
    return results
