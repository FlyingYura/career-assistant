import logging
import re
import time
from contextvars import ContextVar

from agents import RunContextWrapper, function_tool

from . import actions, interviews, turn, github_import
from .state import AppState
from .vacancy import URL_RE, VacancyError

# Scoped to one assistant turn, including async tool calls.
vacancy_message = ContextVar("vacancy_message", default="")


def supplied_urls(text):
    return frozenset(url.rstrip(".,;") for url in URL_RE.findall(text))


def can_import(message):
    """Only expose the importer for links or plausible pasted descriptions."""
    if supplied_urls(message):
        return True
    text = message.strip()
    if len(text) < 80:
        return False
    return bool(re.search(r"(?im)(?:requirements|responsibilities|qualifications|we (?:are |seek|offer)|"
                          r"you will|must.have|years? of experience|обов’язки|вимоги|пропонуємо|^[-•*] )", text)
                or ("\n" in text and len(text) >= 180))


log = logging.getLogger("career.tools")


def _traced(ctx: RunContextWrapper[AppState], name: str, args: dict, fn) -> str:
    guard = turn.current.get()
    if guard:
        cached = guard.start(name)
        if cached is not None:
            return cached
    state = ctx.context
    state.emit({"type": "tool_call", "name": name, "args": args})
    started = time.time()
    try:
        output = fn()
    except (VacancyError, github_import.GitHubError) as exc:
        output = f"ERROR: {exc}"
    except Exception as exc:
        log.exception("tool %s failed", name)
        output = "ERROR: The action failed. Check the workspace and retry."
    if guard:
        guard.record(name, output)
    state.emit({"type": "tool_output", "name": name, "output": output[:4000],
                "seconds": round(time.time() - started, 1)})
    return output


@function_tool
def read_vacancy(ctx: RunContextWrapper[AppState], source: str) -> str:
    """Load a job vacancy and extract its requirements. Accepts a URL (LinkedIn, DOU, Djinni, Work.ua or any
    public vacancy page) or full posting pasted in this message. Never reload an existing role by title.
    Use skill_gap_check directly for the current vacancy.

    Args:
        source: The vacancy URL, or the complete vacancy text.
    """
    message = vacancy_message.get()
    urls = supplied_urls(source)
    # A supplied link does not authorize invented text alongside it.
    links_only = urls and not URL_RE.sub("", source).strip(" \t\r\n,;.")
    if not links_only and (len(source.strip()) < 80 or not can_import(source)
                           or " ".join(source.split()) not in " ".join(message.split())):
        return turn.reject("read_vacancy", "Select a saved vacancy or paste the full posting to review a new role.")
    if urls and not urls.issubset(supplied_urls(message)):
        return turn.reject("read_vacancy", "Paste the vacancy link or use Discover to search for jobs.")
    return _traced(ctx, "read_vacancy", {"source": source[:200]},
                   lambda: actions.load_vacancy(ctx.context, source))


@function_tool
def skill_gap_check(ctx: RunContextWrapper[AppState]) -> str:
    """Compare every requirement of the loaded vacancy with the candidate's REAL experience from the knowledge
    base (resume and project notes). Returns a table with match / partial / missing, evidence and a score.
    """
    return _traced(ctx, "skill_gap_check", {}, lambda: actions.run_skill_gap(ctx.context))


@function_tool
def cover_letter_saver(ctx: RunContextWrapper[AppState], notes: str) -> str:
    """Write a cover letter adapted to the loaded vacancy, using only verified facts about the candidate, run a
    grounding check against fabricated skills, and save the letter to a file.

    Args:
        notes: Extra wishes from the user (tone, emphasis, length) or an empty string.
    """
    return _traced(ctx, "cover_letter_saver", {"notes": notes[:120]}, lambda: actions.write_letter(ctx.context, notes))


@function_tool
def interview_question(ctx: RunContextWrapper[AppState], topic: str, track: interviews.Track = "technical",
                       repository: str = "") -> str:
    """Pick the next mock-interview question from the interview question bank.

    Args:
        topic: Optional focus within a mode, such as Python or SQL. Empty for automatic.
        track: Interview mode. Use github for project discussion, vacancy for the active role.
        repository: Imported repository name for github mode, otherwise empty.
    """
    state = ctx.context
    repo = next((p["url"] for p in state.projects if p["name"].casefold() == repository.casefold()), "")
    return _traced(ctx, "interview_question", {"topic": topic, "track": track},
                   lambda: actions.ask_question(state, topic, track=track, project=repo, adaptive=True))


@function_tool
def evaluate_answer(ctx: RunContextWrapper[AppState], answer: str) -> str:
    """Score the user's answer to the current interview question against the reference key points.

    Args:
        answer: The user's answer, copied exactly.
    """
    if turn.current.get() and answer.strip() != vacancy_message.get().strip():
        return turn.reject("evaluate_answer", "I couldn’t verify the exact answer. Please send the answer on its own.")
    return _traced(ctx, "evaluate_answer", {"answer": answer[:120]}, lambda: actions.grade_answer(ctx.context, answer))


@function_tool
def search_knowledge_base(ctx: RunContextWrapper[AppState], query: str, scope: str) -> str:
    """Semantic search (RAG) over the knowledge base. Use it to answer questions about the candidate's own
    experience or about interview topics.

    Args:
        query: What to look for, e.g. 'experience with Docker' or 'difference between bagging and boosting'.
        scope: 'candidate' for the resume and projects, 'interview' for the question bank, 'all' for both.
    """
    if scope not in {"candidate", "interview", "all"} or not query.strip():
        return turn.reject("search_knowledge_base", "Specify a topic to look up in your portfolio or interview materials.")
    return _traced(ctx, "search_knowledge_base", {"query": query, "scope": scope},
                   lambda: actions.kb_lookup(ctx.context, query, scope))


@function_tool
def import_github_projects(ctx: RunContextWrapper[AppState], username: str) -> str:
    """Import the candidate's public GitHub repositories (descriptions and README files) into the knowledge base
    so they count as evidence of experience. Use it when the user asks to pull projects from GitHub.

    Args:
        username: GitHub username or profile URL, or an empty string to use the GitHub link from the resume.
    """
    if turn.current.get():
        explicit = re.search(r"(?:github\.com/|(?<!\w)@)([a-z0-9][a-z0-9-]{0,38})\b", vacancy_message.get(), re.I)
        if explicit:
            username = explicit[1]
    if turn.current.get() and username.strip():
        try:
            login = github_import.parse_username(username)
        except github_import.GitHubError:
            return turn.reject("import_github_projects", "Specify a valid GitHub username.")
        if not re.search(r"(?<![\w-])" + re.escape(login) + r"(?![\w-])", vacancy_message.get(), re.I):
            return turn.reject("import_github_projects", "Please include your GitHub username in the import request.")
        username = login
    return _traced(ctx, "import_github_projects", {"username": username},
                   lambda: actions.github_summary(ctx.context, username))


@function_tool
def learning_resources(ctx: RunContextWrapper[AppState], topics: str) -> str:
    """Build a learning plan with real study links (roadmaps, official docs, W3Schools, courses, YouTube videos)
    for skills the candidate is missing for the loaded vacancy and for weak mock-interview answers.

    Args:
        topics: Comma-separated topics the user wants to study, or an empty string to choose the topics
            automatically from the skill gaps and weak interview answers.
    """
    return _traced(ctx, "learning_resources", {"topics": topics}, lambda: actions.make_learning_plan(ctx.context, topics))


@function_tool
def search_workspace(ctx: RunContextWrapper[AppState], query: str) -> str:
    """Look up saved roles, application notes, interview answers, study progress and imported projects.
    Use an empty query for a recent overview or a keyword such as Docker or a company name.
    """
    def lookup():
        s = ctx.context
        rows = []
        for job in reversed(list(s.jobs.values())):
            v = job["vacancy"]
            rows.append(f"Application: {v.get('title')} at {v.get('company')} · {job['stage']} · "
                        f"Follow-up {job.get('reminder')} · {job.get('tracking', {})} · {job.get('notes', '')[:300]} · "
                        + ", ".join(i["skill"] for i in v.get("requirements", [])))
        for h in reversed(s.history):
            rows.append(f"Interview: {h.get('topic')} · {h['score']}/10 · {h['question']} · "
                        f"{h.get('answer','')[:300]} · Missing: {h.get('missing', [])}")
        for topic, item in s.practice.items():
            rows.append(f"Practice: {topic} · {len(item.get('checks', []))}/3 · {item.get('feedback', '')[:180]}")
        for p in s.projects:
            rows.append(f"Repository: {p['name']} · {p.get('summary')} · {p.get('checks')}")
        words = query.casefold().split()
        hits = [r[:650] for r in rows if all(w in r.casefold() for w in words)]
        return "\n".join(hits[:12])[:4500] or "No workspace records found."
    return _traced(ctx, "search_workspace", {"query": query}, lookup)


TOOLS = [search_workspace, read_vacancy, skill_gap_check, cover_letter_saver, interview_question, evaluate_answer,
         search_knowledge_base, import_github_projects, learning_resources]
