import tempfile
import unittest
from pathlib import Path
from time import time
from unittest.mock import patch

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from app import auth, config


class Authentication(unittest.TestCase):
    def setUp(self):
        from app import server
        self.client = TestClient(server.app)
        self.key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        key = patch.object(auth, "signing_key", return_value=self.key.public_key())
        key.start()
        self.addCleanup(key.stop)

    def headers(self, uid="alice", **changes):
        now = int(time())
        claims = dict(sub=uid, aud=auth.PROJECT, iss="https://securetoken.google.com/" + auth.PROJECT,
                      auth_time=now, iat=now, exp=now + 3600, firebase={"sign_in_provider": "github.com"})
        claims.update(changes)
        token = jwt.encode(claims, self.key, algorithm="RS256", headers={"kid": "test"})
        return {"Authorization": "Bearer " + token}

    def test_private_endpoints(self):
        self.assertEqual(self.client.get("/").status_code, 200)
        for path in ("/api/state", "/api/kb", "/api/letters/test/download", "/api/status"):
            self.assertEqual(self.client.get(path).status_code, 401)
        self.assertEqual(self.client.post("/api/chat").status_code, 401)
        for claims in ({"exp": 1}, {"aud": "another"}, {"iss": "another"}, {"auth_time": time()+600},
                       {"firebase": {"sign_in_provider": "anonymous"}}, {"sub": ""}):
            self.assertEqual(self.client.get("/api/kb", headers=self.headers(**claims)).status_code, 401)
        with patch.object(auth, "signing_key", return_value=rsa.generate_private_key(
                public_exponent=65537, key_size=2048).public_key()):
            self.assertEqual(self.client.get("/api/kb", headers=self.headers()).status_code, 401)

    def test_github_profile_uses_numeric_provider_id(self):
        from app import github_import
        with patch.object(github_import, "_api_json") as lookup:
            for value in ("", "a-name", "123/other", "0123"):
                with self.assertRaises(github_import.GitHubError):
                    github_import.login_from_id(value)
            lookup.assert_not_called()
            lookup.return_value = {"id": 123, "login": "renamed", "name": "Display Name"}
            self.assertEqual(github_import.login_from_id("123"), "renamed")
            lookup.assert_called_once_with("/user/123")
            with self.assertRaises(github_import.GitHubError):
                github_import.login_from_id("456")

    def test_docker_database_import_is_once_per_account(self):
        import sqlite3
        from contextlib import closing
        from app import storage
        with tempfile.TemporaryDirectory() as tmp, patch.multiple(
                config, DATA_DIR=Path(tmp), DATABASE_ROOT=str(Path(tmp) / "native")):
            context = config.account.set("example")
            try:
                config.data_dir().mkdir(parents=True)
                for name in ("workspace.db", "memory.db"):
                    with closing(sqlite3.connect(config.data_dir() / name)) as db:
                        db.execute("CREATE TABLE sample(value TEXT)")
                        db.execute("INSERT INTO sample VALUES ('original')")
                        db.commit()
                for name in ("workspace.db", "memory.db"):
                    with closing(sqlite3.connect(storage.database_dir() / name)) as db:
                        self.assertEqual(db.execute("SELECT value FROM sample").fetchone(), ("original",))
                        db.execute("UPDATE sample SET value='new'")
                        db.commit()
                    with closing(sqlite3.connect(storage.database_dir() / name)) as db:
                        self.assertEqual(db.execute("SELECT value FROM sample").fetchone(), ("new",))
                    with closing(sqlite3.connect(config.data_dir() / name)) as db:
                        self.assertEqual(db.execute("SELECT value FROM sample").fetchone(), ("original",))
            finally:
                config.account.reset(context)

    def test_separate_data_for_same_browser(self):
        from app import server, rag
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp, patch.multiple(
                config, DATA_DIR=Path(tmp), OWNER_UID="owner"), patch.dict(server.STATES, {}, clear=True), \
                patch.dict(rag._accounts, {}, clear=True), patch.object(server.llm, "list_models", return_value=[]):
            alice, bob = self.headers(), self.headers("bob")
            command = dict(action="language", text="German", session_id="same")
            response = self.client.post("/api/workspace", json=command, headers=alice)
            self.assertEqual(response.status_code, 200, response.text)
            upload = self.client.post("/api/kb/upload", data={"kb": "candidate"},
                                      files={"file": ("resume.md", b"Python developer")}, headers=alice)
            self.assertEqual(upload.status_code, 200, upload.text)
            self.assertTrue(self.client.get("/api/kb", headers=alice).json()["files"]["candidate"])
            files = self.client.get("/api/kb", headers=bob).json()["files"]
            self.assertFalse(files["candidate"])
            self.assertTrue(files["interview"])
            self.assertEqual(self.client.get("/api/state?session_id=same", headers=bob).json()["language"], "English")
            server.STATES.clear()
            self.assertEqual(self.client.get("/api/state?session_id=other", headers=alice).json()["language"], "German")
            self.assertIsNone(auth.account_key("owner"))
            self.assertIsNotNone(auth.account_key("alice"))
            self.assertIsNone(config.account.get())
