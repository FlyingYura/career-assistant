from __future__ import annotations

import re
from datetime import datetime, timezone

from . import analysis, github_import, interviews, learning


def search(*args, **kwargs):
    """Retrieval from the vector store (imported lazily so this module stays light)."""
    from . import rag
    return rag.search(*args, **kwargs)


def candidate_chunks() -> list[dict]:
    from . import rag
    return rag.current().all_chunks("candidate")


def load_batch(state, source):
    from .vacancy import split_sources, VacancyError
    summaries, failures = [], []
    for index, part in enumerate(split_sources(source), 1):
        try:
            data = analysis.load_and_extract(part, state.emit)
            summary = analysis.vacancy_summary(data)
        except (VacancyError, ValueError) as exc:
            failures.append(dict(index=index, source=part, error=str(exc)))
            continue
        state.add(data)
        summaries.append(summary)
    if not summaries:
        raise VacancyError(" ".join(f"#{f['index']} {f['error']}" for f in failures))
    return summaries, failures


def load_vacancy(state, source: str) -> str:
    summaries, failures = load_batch(state, source)
    return "\n\n".join(summaries + [f"#{f['index']} {f['error']}" for f in failures])


def run_skill_gap(state) -> str:
    if not state.vacancy:
        return "ERROR: No vacancy is loaded yet. Ask the user for a vacancy link or text and call read_vacancy first."
    report = analysis.skill_gap(state.vacancy["requirements"], search, state.emit, candidate_chunks)
    state.gap_report = report
    return analysis.report_markdown(report, state.vacancy)


def write_letter(state, notes: str) -> str:
    if not state.vacancy:
        return "ERROR: No vacancy is loaded yet. Call read_vacancy first."
    if not state.gap_report:
        run_skill_gap(state)
    state.emit({"type": "progress", "text": "Writing the cover letter from verified facts..."})
    letter, problems = analysis.write_cover_letter(state.vacancy, state.gap_report, search, notes)
    return store_letter(state, letter, problems)


def store_letter(state, letter, problems):
    entry = {"title": state.vacancy["title"], "job": state.active, "text": letter,
             "company": state.vacancy.get("company", ""), "warnings": problems}
    if problems:
        state.letters.append(entry)
        return "Draft needs review before saving: " + "; ".join(problems) + "\n\n" + letter
    name, path = analysis.save_letter(letter, state.vacancy)
    state.letters.append({**entry, "filename": name})
    return f"Cover letter saved to {path}\n\n{letter}"


def adaptive_question(state, topic, track=None, project=""):
    previous = next((h for h in reversed(state.history) if h.get("job") == state.active
                     and h.get("track") == track and h.get("project", "") == project
                     and (not topic or (h.get("topic") or "").casefold() == topic.casefold())), None)
    if not previous or previous.get("mode") or not previous.get("reference"):
        return None
    score = previous["score"]
    if score < 6:
        mode = "Review"
        prompt = "Try again in smaller steps. Explain the core idea first, then walk through one example."
        rubric = "Explain the core idea accurately and give a concrete example."
    elif score < 8:
        mode = "Apply"
        prompt = "Apply your answer to a real project. What would you implement and how would you check it?"
        rubric = "Describe an implementation, a test and its expected result."
    else:
        mode = "Challenge"
        prompt = "What could go wrong in production? Compare two mitigations and explain how you would verify your choice."
        rubric = "Explain a failure mode, compare alternatives, justify a trade-off and propose a test."
    follow_up = interviews.follow_up(track, mode)
    if follow_up:
        prompt, rubric = follow_up
    # Only name concepts from the canonical skill list, never copy an answer key into a question.
    missed = analysis.scan_keywords(" ".join(previous.get("missing", [])))
    if not follow_up and missed and score < 8:
        prompt += f" Where does {missed[0]} fit in?"
        rubric += f" Explain the connection to {missed[0]}."
    question = previous["question"] + " " + prompt
    if question in state.asked:
        return None
    return dict(question=question, reference=previous["reference"] + " " + rubric,
                topic=previous.get("topic") or topic, category=previous.get("category", ""), mode=mode)


def ask_question(state, topic: str, *, adaptive=False, track=None, project="") -> str:
    topics = (topic or "").strip()
    if track != "github":
        project = ""
    elif not any(p["url"] == project for p in state.projects):
        raise ValueError("Choose an imported GitHub project.")
    if track == "vacancy" and not state.vacancy:
        raise ValueError("Select a vacancy first.")
    qa = adaptive_question(state, topics, track, project) if adaptive else None
    if not topics and adaptive:
        recent = {}
        for h in state.history:
            if (h.get("job") == state.active and h.get("topic") and h.get("track") == track
                    and h.get("project", "") == project):
                recent[h["topic"]] = h["score"]
        if recent and min(recent.values()) < 7:
            topics = min(recent, key=recent.get)
    if track in (None, "technical", "vacancy") and not topics and state.gap_report:
        weak = [i["skill"] for i in state.gap_report["items"] if i["verdict"] != "match" and i["kind"] == "must"]
        topics = weak[0] if weak else ""
    if track:
        qa = qa or interviews.pick(state, track, topics, project)
        if not qa and topics and not topic:
            qa = interviews.pick(state, track, "", project)
        if not qa:
            raise ValueError("No unused question matches this topic in this mode. Clear the topic or try another mode.")
        qa.update(track=track, project=project)
    qa = qa or analysis.next_question(topics, state.asked, search)
    if qa is None and adaptive and not topic:
        qa = analysis.next_question("", state.asked, search)
    if qa is None:
        return "No more unused questions for that topic. Try another topic or say 'any topic'."
    state.current_question = qa
    state.asked.append(qa["question"])
    return f"Interview question ({qa['topic']}): {qa['question']}\n\nAsk the user this question and wait for their answer."


def grade_answer(state, answer: str) -> str:
    if not state.current_question:
        return "ERROR: No interview question is active. Call interview_question first."
    evaluation = analysis.evaluate_answer(state.current_question, answer, search)
    state.scores.append(evaluation["score"])
    qa = state.current_question
    text = analysis.evaluation_markdown(qa, evaluation)
    if evaluation["score"] <= 5:
        state.weak_topics.append({"category": qa.get("category", ""), "question": qa["question"], "score": evaluation["score"]})
        hint = learning.quick_links(qa.get("category", ""), qa["question"])
        text += "\n\n" + (hint or "Ask for a learning plan to get study materials.")
    state.history.append(dict(job=state.active, question=qa["question"], answer=answer, feedback=text,
                              track=qa.get("track"), project=qa.get("project", ""),
                              topic=qa.get("topic"), score=evaluation["score"], mode=qa.get("mode"),
                              category=qa.get("category"), reference=qa.get("reference"),
                              at=datetime.now(timezone.utc).isoformat(), missing=evaluation.get("missing", [])))
    state.current_question = None
    return text


def kb_lookup(state, query: str, scope: str) -> str:
    scope = scope if scope in ("candidate", "interview") else None
    hits = search(query, kb=scope, k=3)
    if not hits:
        return "Nothing relevant was found in the knowledge base."
    lines = []
    for h in hits:
        label = analysis._short_source(h)
        lines.append(f"[{label}] {h['text'][:600]}")
    return "\n\n".join(lines)


def import_github(username: str, max_repos: int = 15, progress=None, state=None) -> dict:
    """Use the same evidence and cache as the Library."""
    from . import projects, rag
    user, repos = projects.listing(username)
    selected = [r["name"] for r in repos if r.get("size") != 0][:max(1, min(max_repos, 40))]
    if not selected:
        raise github_import.GitHubError("No public repositories with files were found.")
    entries = projects.sync(user, selected, listing_result=(user, repos), progress=progress)
    if state is not None:
        state.projects = entries
    result = dict(username=user, file=github_import.OUTPUT_NAME, skipped=[],
                  imported=[dict(name=p["name"], language=p["language"], has_readme=p["has_readme"])
                            for p in entries])
    if progress:
        progress("Re-indexing the knowledge base...")
    result["chunks"] = rag.current().build()
    return result


def github_summary(state, username: str) -> str:
    result = import_github(username, state=state, progress=lambda text: state.emit({"type": "progress", "text": text}))
    from . import rag
    state.invalidate(rag.current().version)
    names = ", ".join(i["name"] for i in result["imported"])
    out = (f"Imported {len(result['imported'])} repositories from github.com/{result['username']}: {names}. "
           f"Knowledge base re-indexed ({result['chunks']} chunks). Skill-gap checks will now use these projects as evidence.")
    if result["skipped"]:
        out += f" Skipped (no README or description): {', '.join(result['skipped'])}."
    return out


def make_learning_plan(state, topics: str) -> str:
    requested = [t.strip() for t in re.split(r"[,;\n]", topics or "") if t.strip()]
    if not requested and not state.gap_report and not state.weak_topics:
        return ("ERROR: Nothing to base a plan on yet. Run skill_gap_check for a vacancy or finish a mock-interview "
                "question first, or name the topics to study.")
    ranked = learning.collect_topics(state.gap_report, state.weak_topics, requested)
    if not ranked:
        return "Nothing to study: all must-have requirements are covered and no interview answers were weak."
    plan = learning.build_plan(ranked, progress=lambda t: state.emit({"type": "progress", "text": t}))
    state.learning_plan = plan
    title = state.vacancy["title"] if state.vacancy else ""
    return learning.plan_markdown(plan, title)
