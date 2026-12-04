from __future__ import annotations

import threading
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
    emit: Callable[[dict], None] = field(default=_noop)
    busy: threading.Lock = field(default_factory=threading.Lock)

    def public(self) -> dict:
        vacancy = None
        if self.vacancy:
            vacancy = {k: self.vacancy.get(k) for k in
                       ("title", "company", "url", "source_type", "location", "seniority", "extraction")}
            vacancy["requirements"] = self.vacancy.get("requirements", [])
            vacancy["chars"] = len(self.vacancy.get("text", ""))
        return {
            "vacancy": vacancy,
            "gap_report": self.gap_report,
            "letters": self.letters,
            "learning_plan": self.learning_plan,
            "interview": {
                "asked": len(self.asked),
                "scores": self.scores,
                "current_question": (self.current_question or {}).get("question"),
            },
        }
