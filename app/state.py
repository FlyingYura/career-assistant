from __future__ import annotations

import threading
from uuid import uuid4
from datetime import date
from dataclasses import dataclass, field
from typing import Callable, Optional


def _noop(_event: dict) -> None:
    return None


@dataclass
class AppState:
    session_id: str
    vacancy: Optional[dict] = None
    gap_report: Optional[dict] = None
    letters: list = field(default_factory=list)
    current_question: Optional[dict] = None
    asked: list = field(default_factory=list)
    scores: list = field(default_factory=list)
    weak_topics: list = field(default_factory=list)
    learning_plan: Optional[list] = None
    jobs: dict = field(default_factory=dict)
    active: str = ""
    version: str = ""
    base_resume: dict = field(default_factory=dict)
    weekly_topics: int = 2
    profile: dict = field(default_factory=dict)
    preferences: dict = field(default_factory=dict)
    onboarded: bool = False
    guidance: dict = field(default_factory=dict)
    projects: list = field(default_factory=list)
    practice: dict = field(default_factory=dict)
    history: list = field(default_factory=list)
    transcript: list = field(default_factory=list)
    chat_id: str = ""
    chats: dict = field(default_factory=dict)
    memories: dict = field(default_factory=dict)
    watch: dict = field(default_factory=dict)
    language: str = "English"
    emit: Callable[[dict], None] = field(default=_noop)
    busy: threading.Lock = field(default_factory=threading.Lock)

    def __post_init__(self):
        # Pre-thread workspaces already have SDK memory keyed by this session.
        self.chat_id = self.chat_id or self.session_id
        for message in self.transcript:
            message.setdefault("thread", self.chat_id)
            self.chats.setdefault(message["thread"], dict(title=message["text"][:80]))

    def record_chat(self, message, reply):
        from datetime import datetime, timezone
        info = self.chats.setdefault(self.chat_id, dict(title=" ".join(message.split())[:80]))
        info.update(updated=datetime.now(timezone.utc).isoformat(), job=self.active)
        self.transcript.extend([dict(thread=self.chat_id, role="user", text=message),
                                dict(thread=self.chat_id, role="bot", text=reply)])

    def chat_index(self):
        previews = {}
        for message in self.transcript:
            previews[message.get("thread", self.chat_id)] = message["text"][:140]
        return sorted((dict(info, id=key, preview=previews.get(key, "")) for key, info in self.chats.items()),
                      key=lambda c: (c.get("pinned", False), c.get("updated", "")), reverse=True)

    def snapshot(self):
        if self.active:
            self.jobs[self.active].update(vacancy=self.vacancy, report=self.gap_report,
                                          plan=self.learning_plan, question=self.current_question)

    def select(self, key):
        self.snapshot()
        job = self.jobs[key]
        self.active = key
        self.vacancy, self.gap_report = job["vacancy"], job.get("report")
        self.learning_plan, self.current_question = job.get("plan"), job.get("question")

    def add(self, vacancy):
        key = uuid4().hex
        self.jobs[key] = dict(id=key, vacancy=vacancy, stage="Saved", notes="", reminder="",
                              applied="", created=date.today().isoformat())
        self.select(key)

    def invalidate(self, version):
        if version != self.version:
            self.version = version
            self.gap_report = self.learning_plan = None
            for job in self.jobs.values():
                job.update(report=None, plan=None)
                job.pop("suggestions", None)
                job.pop("original", None)
                if job.get("resume"):
                    job["stale"] = True
            for letter in self.letters:
                letter["stale"] = True

    def public(self) -> dict:
        self.snapshot()
        vacancy = None
        if self.vacancy:
            vacancy = {k: self.vacancy.get(k) for k in
                       ("title", "company", "url", "source_type", "location", "seniority", "extraction")}
            vacancy["requirements"] = self.vacancy.get("requirements", [])
            vacancy["chars"] = len(self.vacancy.get("text", ""))
        return {
            "jobs": [{k: v for k, v in job.items() if k != "question"} for job in self.jobs.values()],
            "projects": self.projects, "active": self.active, "practice": self.practice, "history": self.history,
            "transcript": [m for m in self.transcript if m.get("thread", self.chat_id) == self.chat_id],
            "chat_id": self.chat_id, "chats": self.chat_index(), "language": self.language,
            "memories": self.memories, "guidance": self.guidance,
            "profile": self.profile, "preferences": self.preferences, "onboarded": self.onboarded,
            "base_resume": self.base_resume, "weekly_topics": self.weekly_topics,
            "vacancy": vacancy,
            "gap_report": self.gap_report,
            "letters": self.letters,
            "learning_plan": self.learning_plan,
            "interview": {
                "mode": (self.current_question or {}).get("mode"),
                "track": (self.current_question or {}).get("track"),
                "project": (self.current_question or {}).get("project"),
                "topic": (self.current_question or {}).get("topic"),
                "asked": len(self.asked),
                "scores": self.scores,
                "current_question": (self.current_question or {}).get("question"),
            },
        }
