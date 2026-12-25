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
    projects: list = field(default_factory=list)
    practice: dict = field(default_factory=dict)
    history: list = field(default_factory=list)
    transcript: list = field(default_factory=list)
    chat_id: str = ""
    language: str = "English"
    emit: Callable[[dict], None] = field(default=_noop)
    busy: threading.Lock = field(default_factory=threading.Lock)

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
            "transcript": self.transcript, "language": self.language,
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
