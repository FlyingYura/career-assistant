from __future__ import annotations

import re

from . import analysis, github_import, learning


def search(*args, **kwargs):
    """Retrieval from the vector store (imported lazily so this module stays light)."""
    from . import rag
    return rag.search(*args, **kwargs)


def candidate_chunks() -> list[dict]:
    from . import rag
    return rag.KB.all_chunks("candidate")


def load_vacancy(state, source: str) -> str:
    data = analysis.load_and_extract(source, state.emit)
    state.vacancy = data
    state.gap_report = None
    state.learning_plan = None
    return analysis.vacancy_summary(data)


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
    name, path = analysis.save_letter(letter, state.vacancy)
    state.letters.append({"filename": name, "title": state.vacancy["title"],
                          "company": state.vacancy.get("company", ""), "warnings": problems})
    out = f"Cover letter saved to {path}\n\n{letter}"
    if problems:
        out += ("\n\nGrounding warnings (check the wording before sending): " + "; ".join(problems)
                + ". Mentioning a missing skill is fine only as willingness to learn.")
    else:
        out += "\n\nGrounding check passed: no unsupported skills or years of experience were claimed."
    return out


def ask_question(state, topic: str) -> str:
    topics = (topic or "").strip()
    if not topics and state.gap_report:
        weak = [i["skill"] for i in state.gap_report["items"] if i["verdict"] != "match" and i["kind"] == "must"]
        topics = weak[0] if weak else ""
    qa = analysis.next_question(topics, state.asked, search)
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


def import_github(username: str, max_repos: int = 15, progress=None) -> dict:
    """Pull README files of the user's public repos into the knowledge base and re-index it."""
    from . import rag
    result = github_import.import_profile(username, max_repos=max_repos, progress=progress)
    if progress:
        progress("Re-indexing the knowledge base...")
    result["chunks"] = rag.KB.build()
    return result


def github_summary(state, username: str) -> str:
    result = import_github(username, progress=lambda text: state.emit({"type": "progress", "text": text}))
    state.gap_report = None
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
