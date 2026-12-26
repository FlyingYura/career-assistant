import unittest
from app import workflow
from app.state import AppState
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from app import config, storage


class ChatThreads(unittest.TestCase):
    def test_legacy_and_new_conversations(self):
        state = AppState("legacy", transcript=[{"role": "user", "text": "Earlier message"}])
        def command(action, **args):
            workflow.execute(state, workflow.Command(session_id="legacy", action=action, **args))
        old = state.chat_id
        self.assertEqual(old, "legacy")
        command("reset")
        second = state.chat_id
        self.assertNotEqual(second, old)
        self.assertFalse(state.public()["transcript"])
        state.record_chat("New question", "New response")
        command("chat_rename", thread=old, text="Pinned topic")
        command("chat_pin", thread=old)
        with TemporaryDirectory() as tmp, patch.object(config, "USE_POSTGRES", False), \
                patch.object(storage, "database_dir", return_value=Path(tmp)):
            storage.save(state)
            state = storage.restore("legacy")
        self.assertEqual(state.public()["chats"][0]["title"], "Pinned topic")
        command("chat_open", thread=old)
        self.assertEqual([m["text"] for m in state.public()["transcript"]], ["Earlier message"])
        command("chat_open", thread=second)
        self.assertEqual([m["text"] for m in state.public()["transcript"]], ["New question", "New response"])
        with self.assertRaises(ValueError):
            command("chat_open", thread="unknown")
        self.assertEqual(state.chat_id, second)
