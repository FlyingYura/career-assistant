import unittest
from unittest.mock import patch

from app import actions, interviews, workflow, learning, rag
from app.state import AppState


class InterviewModes(unittest.TestCase):
    def setUp(self):
        self.state = AppState("test")

    def ask(self, track, **kw):
        workflow.execute(self.state, workflow.Command(session_id="test", action="question", track=track, **kw))
        return self.state.current_question

    def test_shared_content_keeps_workspace_version(self):
        from types import SimpleNamespace
        from langchain_core.documents import Document
        private = Document(page_content="My profile", metadata={"kb":"candidate", "ext":".txt"})
        shared = Document(page_content="New questions", metadata={"kb":"interview", "ext":".txt", "shared":True})
        kb = rag.KnowledgeBase()
        with patch.object(kb, "_embeddings", return_value=(SimpleNamespace(), "test")), patch("app.rag.Chroma"), \
                patch("app.rag.load_documents", side_effect=[[private], [shared, private]]):
            kb.build()
            version = kb.version
            kb.build()
            self.assertEqual(kb.version, version)
        self.assertEqual(workflow.assignment("RAG"), learning.STUDY_GUIDES["RAG"]["exercise"])

    def test_banks(self):
        for track in ("technical", "behavioral", "coding", "hr", "design"):
            first = self.ask(track)
            self.assertIn("**Key points:**", first["reference"])
            second = self.ask(track)
            self.assertNotEqual(first["question"], second["question"])
            self.assertEqual(self.state.public()["interview"]["track"], track)

    def test_specific_topic_and_missing_question(self):
        self.assertIn("JavaScript", self.ask("coding", topic="JavaScript")["question"])
        qa = self.ask("coding", topic="SQL")
        self.assertIn("SQL", qa["question"])
        with self.assertRaises(ValueError):
            self.ask("coding", topic="NonexistentTopic")
        self.assertEqual(qa, self.state.current_question)

    def test_personalized(self):
        with self.assertRaises(ValueError):
            self.ask("vacancy")
        self.state.add(dict(title="Backend engineer", requirements=[dict(skill="Python")]))
        question = self.ask("vacancy")["question"]
        self.assertIn("Backend engineer", question)
        self.assertIn("Python", question)
        self.state.projects = [dict(name="Books", url="repo", summary="Library search")]
        with self.assertRaises(ValueError):
            self.ask("github", project="unselected")
        qa = self.ask("github", project="repo")
        self.assertIn("Library search", qa["question"])
        self.assertIn("Books", qa["question"])

    def test_follow_ups_stay_in_mode(self):
        self.ask("behavioral")
        with patch("app.actions.analysis.evaluate_answer", return_value=dict(score=7, covered=[], missing=[], tip="", own_example="")):
            actions.grade_answer(self.state, "My example")
        self.assertEqual(self.state.history[-1]["track"], "behavioral")
        self.assertNotIn("mode", self.ask("hr", adaptive=True))
        self.assertEqual(self.ask("behavioral", adaptive=True)["mode"], "Apply")
