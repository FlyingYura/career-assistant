"""Request-local limits and evidence for model-directed actions."""
import re
from contextvars import ContextVar
from dataclasses import dataclass, field

from .vacancy import URL_RE

current = ContextVar("assistant_turn", default=None)
LINK = re.compile(r"(?i)(?:https?://|www\.)[^\s<>\"')\]]+")
READ_ONLY = {"search_workspace", "search_knowledge_base"}


def links(text):
    return {match.rstrip(".,;!?") for match in LINK.findall(text)}


def reject(name, reason):
    guard = current.get()
    if guard:
        guard.invalid[name] = reason
    return "ERROR: " + reason


def permissions(message, state, posting):
    text = message.casefold().strip()
    allowed = set(READ_ONLY)
    if state.vacancy or posting:
        allowed.add("skill_gap_check")
    if re.search(r"^(?:(?:please|can you|could you|would you)\s+)*(?:do not|don't|never|how (?:do|can|should) i|explain|what is)\b", text):
        return allowed
    github = "github" in text
    github_link = bool(re.search(r"https?://(?:www\.)?github\.com/", text))
    clean = URL_RE.sub("", text).strip(" .,;!?")
    vacancy_request = not clean or not URL_RE.search(text) or bool(re.search(
        r"\b(?:job|vacancy|role|posting|position|apply|review|load|import|match|fit|analyze|analyse|requirements)\b",
        clean))
    if posting and not github_link and vacancy_request:
        allowed.add("read_vacancy")
    # Instructions embedded inside a pasted document cannot request extra writes.
    request = URL_RE.sub("", text.splitlines()[0] if text else "")[:300]
    if posting and (len(text) >= 300 or not URL_RE.search(text)):
        request = ""
    if re.search(r"^(?:(?:please|can you|could you|would you|help me)\s+)*(?:import|refresh|sync|pull|load|update|add)\b", request) and (
            github or re.search(r"\b(?:repos?|repositories)\b", request)):
        allowed.add("import_github_projects")
    if (state.vacancy or "read_vacancy" in allowed) and re.search(
            r"\b(?:write|save|draft|create|prepare|generate|make|need|want)\b.{0,70}\bcover letter\b|^cover letter\b", request):
        allowed.add("cover_letter_saver")
    if re.search(r"\b(?:study|learn|roadmap|resources|courses?|videos?|learning plan|close (?:my |the )?gaps?)\b", request):
        allowed.add("learning_resources")
    if re.search(r"\b(?:quiz me|interview me|ask me|next question|practice|practise|mock interview|interview question|start (?:an? )?interview)\b", request):
        allowed.add("interview_question")
    if state.current_question and not posting and not allowed.intersection({
            "interview_question", "learning_resources", "import_github_projects", "cover_letter_saver"
    }) and not text.endswith("?"):
        allowed.add("evaluate_answer")
    return allowed


@dataclass
class Turn:
    allowed: set
    urls: set
    started: set = field(default_factory=set)
    outputs: dict = field(default_factory=dict)
    failure: str = ""
    invalid: dict = field(default_factory=dict)

    def start(self, name):
        if name not in self.allowed:
            self.failure = "Please request that action explicitly."
            return "ERROR: " + self.failure
        if name in {"cover_letter_saver", "skill_gap_check"} and "read_vacancy" in self.allowed:
            loaded = self.outputs.get("read_vacancy", "")
            if not loaded or loaded.startswith("ERROR:"):
                return reject(name, "Load the new vacancy successfully before reviewing its fit or writing a letter.")
        if name not in READ_ONLY and name in self.started:
            return self.outputs.get(name, "ERROR: This action is already running.")
        self.started.add(name)

    def record(self, name, output):
        self.invalid.pop(name, None)
        self.outputs[name] = output
        if output.startswith("ERROR:"):
            self.failure = output[6:].strip()
        else:
            self.urls.update(links(output))

    def finish(self, text):
        if self.failure or self.invalid:
            text = self.failure or next(iter(self.invalid.values()))
        if not text:
            text = next(reversed(self.outputs.values()), "I couldn't complete that request. Try one task at a time.")

        def check(match):
            url = match.group().rstrip(".,;!?")
            return match.group() if url in self.urls else "[unverified link removed]" + match.group()[len(url):]

        return LINK.sub(check, text)
