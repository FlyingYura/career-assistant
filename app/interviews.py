"""Mode-specific question selection. Only server-side workspace data supplies context."""
from pathlib import Path
from typing import Literal
import random
import re

from . import config

Track = Literal["technical", "hr", "behavioral", "github", "vacancy", "design", "coding"]
BANK = Path(__file__).with_name("interview_bank")


def questions(track):
    paths = [BANK / (track + ".md")]
    # Include the account's original bank and custom technical questions.
    if track in ("technical", "behavioral"):
        paths.extend(p for p in sorted((config.kb_dir() / "interview").rglob("*.md"))
                     if ("behavior" in p.stem.lower()) == (track == "behavioral"))
    for path in paths:
        category = path.stem
        for section in re.split(r"(?=^##(?:# Q:)? )", path.read_text(encoding="utf8", errors="replace"), flags=re.M):
            if section.startswith("## "):
                category = section.splitlines()[0][3:].strip()
            elif section.startswith("### Q:"):
                question, _, reference = section.partition("\n")
                if reference.strip():
                    yield dict(question=question[6:].strip(), reference=reference.strip(), category=category)


def contextual(state, track, project):
    if track == "github":
        repo = next((p for p in state.projects if p["url"] == project), None)
        if not repo:
            raise ValueError("Choose an imported GitHub project.")
        subject = repo["name"]
        summary = " ".join((repo.get("summary") or "").split())
        context = f"{subject} — {summary[:160]}" if summary else subject
        for skill in [s for s in repo.get("skills", []) if s["level"] >= 4][:4]:
            source = skill["sources"][0]
            yield dict(question=f"{subject} · {source['path']}\nWhat role does {skill['label']} play "
                                "here? Explain one decision and what you personally contributed.",
                       category=subject, reference=f"Discuss the {skill['label']} {source['kind']} "
                       "and its purpose. Separate personal contributions from the team's work.")
        for edge in repo.get("edges", [])[:3]:
            relation = f"{edge['source']} → {edge['kind']} → {edge['target']}"
            yield dict(question=f"{subject} · {relation}\nHow does this connection work? "
                                "What could go wrong and how would you test it?", category=subject,
                       reference=f"Explain {relation}, the responsibilities on each side, "
                                 "a concrete failure case and how to verify the behavior.")
        for item in questions(track):
            yield dict(item, question=f"{context}\n{item['question']}", category=subject,
                       reference=item["reference"] + "\nRepository description (context only): " + summary[:600])
    elif track == "vacancy":
        vacancy = state.vacancy
        if not vacancy:
            raise ValueError("Select a vacancy first.")
        title = vacancy.get("title") or "this role"
        skills = list(dict.fromkeys(r["skill"] for r in vacancy.get("requirements", []) if r.get("skill")))
        for item in questions(track):
            for skill in skills or [title]:
                yield dict(item, category=skill, question=f"{title} · {skill}\n{item['question']}" if skills
                           else f"{title}\n{item['question']}", reference=item["reference"] +
                           "\nRole context: " + skill + " — " + (vacancy.get("text") or "")[:700])
    else:
        yield from questions(track)


def follow_up(track, mode):
    if track in ("behavioral", "hr"):
        return {
            "Review": ("Give one specific example. What was your part?", "Distinguish personal actions from the team's."),
            "Apply": ("How did you know the outcome was useful?", "Describe a verifiable outcome or feedback."),
            "Challenge": ("What would you do differently with a skeptical teammate?", "Consider their perspective and a concrete adjustment."),
        }[mode]
    if track == "coding":
        return {
            "Review": ("Trace your approach on a small input.", "Show intermediate state and the expected output."),
            "Apply": ("Which boundary case could break your code? Write a test.", "Give an input, expected result and explanation."),
            "Challenge": ("How would memory limits change your solution?", "Explain a time and space trade-off and its limits."),
        }[mode]
    if track == "design":
        return {
            "Review": ("Trace a single request end to end.", "Show component boundaries and state changes."),
            "Apply": ("What would you monitor after launch?", "Identify a user-facing metric and failure threshold."),
            "Challenge": ("What if a dependency fails during peak traffic?", "Explain degradation, recovery and testing."),
        }[mode]
    return None


def pick(state, track, topic, project):
    topic = topic.strip()
    if topic.casefold() in ("any", "auto", "random"):
        topic = ""
    languages = {"python", "javascript", "typescript", "java", "c#", "c++", "go", "rust", "kotlin", "swift", "ruby", "php"}
    language = topic.casefold() if track == "coding" and topic.casefold() in languages else ""
    words = set(re.findall(r"[\w+#]+", topic.casefold())) - {"and", "or", "the", "in", "of", "with"}
    ranked = []
    asked = set(state.asked)
    for item in contextual(state, track, project):
        if item["question"] in asked:
            continue
        if language and item["category"] in ("Arrays and strings", "Data structures"):
            item["question"] = f"Use {topic}. " + item["question"]
        text = (item["category"] + " " + item["question"]).casefold()
        score = len(words.intersection(re.findall(r"[\w+#]+", text)))
        if words and not score:
            continue
        ranked.append((score + 2 * bool(topic and topic.casefold() in text), item))
    if not ranked:
        return None
    best = max(score for score, _ in ranked)
    chosen = random.choice([item for score, item in ranked if score == best])
    return dict(chosen, topic=topic or chosen["category"], track=track, project=project)
