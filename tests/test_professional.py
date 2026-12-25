import unittest
from unittest.mock import patch

from app import actions, workflow
from app.state import AppState
from app.resume_layout import Line, reconstruct


class CareerTools(unittest.TestCase):
    def setUp(self):
        self.state = AppState(session_id="test")

    def command(self, action, **kwargs):
        workflow.execute(self.state, workflow.Command(session_id="test", action=action, **kwargs))

    def test_two_column_resume_drawing_order(self):
        lines = [
            Line(10, 810, 20, "LEE"), Line(10, 785, 20, "ADA"),
            Line(10, 585, 10, "Builds low-"), Line(10, 570, 10, "code tools."),
            Line(10, 605, 14, "PROFILE"),
            Line(10, 100, 8, "Email"), Line(45, 100, 8, ": a@example.org"),
            Line(270, 730, 9, "Designed a service"), Line(270, 717, 9, "for teams."),
            Line(270, 704, 9, "Tested the API."),
            Line(254, 780, 11, "RELEVANT PROJECT"),
            Line(254, 755, 10, "Service portal"),
            Line(254, 605, 11, "TECHNICAL SKILLS"),
            Line(270, 580, 9, "Tools: Docker,"), Line(270, 567, 9, "Linux"),
            Line(270, 554, 9, "Data: SQL"), Line(10, 122, 12, "CONTACT INFORMATION"),
        ]
        result = reconstruct(lines, 595)
        self.assertEqual(result, "# LEE ADA\n\n## Contact\nEmail: a@example.org\n\n"
                         "## Profile\nBuilds low-code tools.\n\n## Relevant projects\n"
                         "### Service portal\n- Designed a service for teams.\n- Tested the API.\n\n"
                         "## Technical skills\nTools: Docker, Linux\nData: SQL")
        self.assertIsNone(reconstruct(lines[:6], 595))

    def test_preserve_resume_and_restore_as_new(self):
        self.command("resume", base=True, text="Base résumé", template="Compact")
        self.state.add({"title": "Engineer"})
        job = self.state.jobs[self.state.active]
        job.update(resume="Original", resume_version="old")
        self.command("resume", text="Revision", template="Classic")
        self.command("resume", text="Revision", template="Classic")
        self.command("resume", text="Original")
        self.assertEqual([v["text"] for v in job["versions"]], ["Original", "Revision", "Original"])
        self.assertEqual(job["versions"][1]["template"], "Classic")
        self.state.invalidate("new")
        self.assertTrue(job["stale"])
        self.assertEqual(self.state.public()["base_resume"]["resume"], "Base résumé")
        self.assertEqual(len(job["versions"]), 3)
        with self.assertRaises(ValueError):
            self.command("resume", text=" ")

    def test_resume_format_only_version(self):
        self.state.add({"title": "Engineer"})
        layout = [{"kind": "name", "align": "center", "runs": [
            {"text": "Ada", "font": "Georgia", "size": 18, "color": "#9333aa", "bold": True}]}]
        self.command("resume", text="Ada")
        self.command("resume", text="Ada", layout=layout)
        self.command("resume", text="Ada", layout=layout)
        job = self.state.jobs[self.state.active]
        self.assertEqual(len(job["versions"]), 2)
        self.assertEqual(job["versions"][1]["layout"], layout)
        self.assertEqual(job["layout"], layout)
        self.command("resume", text="Ada")
        self.assertIsNone(job["layout"])
        self.assertEqual(job["versions"][1]["layout"], layout)
        with self.assertRaises(ValueError):
            self.command("resume", text="Ada", layout=[{"kind": "name", "runs": [{"text": "Ada", "size": 999}]}])

    def test_tracker_separate_roles(self):
        self.state.add({"title": "First"})
        first = self.state.active
        self.state.add({"title": "Second"})
        self.command("update", job=first, stage="Applied")
        self.command("update", job=first, stage="Applied", tracking={"contact": "Ada", "interview_date": "2030-01-02"})
        self.command("update", job=first, stage="Interview")
        job = self.state.jobs[first]
        self.assertEqual([event["stage"] for event in job["timeline"]], ["Applied", "Interview"])
        self.assertEqual(job["tracking"]["interview_date"], "2030-01-02")
        self.assertNotIn("tracking", self.state.jobs[self.state.active])

    def test_followup_levels_and_isolation(self):
        self.state.add({"title": "Role"})
        for score, level in ((3, "Review"), (7, "Apply"), (9, "Challenge")):
            self.state.current_question = dict(question="Explain SQL joins", topic="SQL", reference="Join keys")
            with patch.object(actions.analysis, "evaluate_answer", return_value=dict(
                    score=score, covered=[], missing=["SQL indexing"], tip="", own_example="")):
                self.command("answer", text="example")
            self.command("question", adaptive=True)
            self.assertEqual(self.state.public()["interview"]["mode"], level)
            if score < 8:
                self.assertIn("Where does SQL fit in?", self.state.current_question["question"])
            self.assertIsNone(actions.adaptive_question(self.state, "SQL"))
        self.state.add({"title": "Different role"})
        self.assertIsNone(actions.adaptive_question(self.state, ""))

    def test_roadmap_retires_weakness_after_recovery(self):
        self.state.profile = dict(role="Python developer", skills="")
        attempt = dict(topic="Docker", question="Explain Docker", job="", score=2)
        self.state.history.append(attempt)
        self.command("plan", weekly_topics=1)
        self.assertEqual(self.state.weekly_topics, 1)
        self.assertIn("Docker", self.state.learning_plan[0]["topic"])
        self.state.history.append(dict(attempt, score=9))
        self.command("plan")
        self.assertTrue(any("Python" in i["topic"] for i in self.state.learning_plan))
        self.assertFalse(any("Docker" in i["topic"] for i in self.state.learning_plan))
