import unittest
from unittest.mock import patch

from app.state import AppState
from app import workspace_search as ws


class WorkspaceSearchTests(unittest.TestCase):
    def test_private_text_and_exact_message_positions(self):
        s = AppState("test")
        s.record_chat("Start", "OK")
        s.record_chat("Tell me about Docker", "See the docs")
        s.chat_id = "second"
        s.record_chat("Another question", "OK")
        s.add(dict(title="Engineer", text="Deploy with Docker"))
        s.base_resume["resume"] = "Maintained Docker images"
        s.letters.append(dict(text="I work with Docker"))
        s.history.append(dict(question="What did you deploy?", answer="Docker images"))
        with patch.dict(ws.os.environ, CAREER_MINILM="0"):
            hits = ws.search(s, "docker")
            self.assertEqual(hits["chat:test"]["message"], 2)
            self.assertEqual(set(hits), {"chat:test", "job:"+s.active, "answer:0", "doc:base", "letter:0"})
            self.assertFalse(hits["doc:base"]["related"])
            self.assertTrue(ws.search(s, "containerization")["chat:test"]["related"])
            self.assertEqual(ws.search(AppState("other"), "docker"), {})
            self.assertEqual(ws.search(s, " "), {})

    def test_local_vectors_and_fallback(self):
        s = AppState("test")
        s.record_chat("Deploy a service", "OK")
        with patch.dict(ws.os.environ, CAREER_MINILM="1"), patch.object(ws, "_vectors", {}):
            with patch.object(ws.matching, "encode", return_value=[[1,0],[1,0]]):
                self.assertTrue(ws.search(s, "release")["chat:test"]["related"])
            with patch.object(ws.matching, "encode", side_effect=RuntimeError()):
                self.assertEqual(ws.search(s, "release"), {})
                self.assertIn("chat:test", ws.search(s, "deploy"))
