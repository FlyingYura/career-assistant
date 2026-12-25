"""PostgreSQL integration tests in a disposable schema on a dedicated test DB."""
import os
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app import config, storage
from app.state import AppState


@unittest.skipUnless(os.getenv("COPILOT_TEST_DATABASE"), "PostgreSQL test database not configured")
class PostgresTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        from app import postgres
        self.pg = postgres
        name = os.environ["COPILOT_TEST_DATABASE"]
        if not name.endswith("_test"):
            raise ValueError("Use a dedicated _test database")
        base = make_url(postgres.url()).set(database=name)
        self.schema = "test_" + uuid4().hex
        self.admin = create_engine(base)
        with self.admin.begin() as connection:
            connection.exec_driver_sql("CREATE SCHEMA " + self.schema)
        self.addCleanup(self.cleanup_database)
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        options = base.update_query_dict({"options": "-csearch_path=" + self.schema + ",public"})
        settings = patch.multiple(config, PG_URL=options, USE_POSTGRES=True,
                                  DATA_DIR=root, DATABASE_ROOT=str(root / "docker"))
        settings.start()
        self.addCleanup(settings.stop)
        self.addCleanup(config.account.reset, config.account.set(None))
        self.addAsyncCleanup(self.close_async)

    async def close_async(self):
        await self.pg.async_engine().dispose()
        self.pg.async_engine.cache_clear()

    def cleanup_database(self):
        self.pg.engine().dispose()
        self.pg.engine.cache_clear()
        with self.admin.begin() as connection:
            connection.exec_driver_sql("DROP SCHEMA " + self.schema + " CASCADE")
        self.admin.dispose()

    def test_career_tools_round_trip(self):
        from app.workflow import Command, execute
        self.pg.initialize()
        config.account.set("a" * 64)
        state = storage.restore("main")
        state.add({"title": "Engineer"})
        for action, fields in [
            ("resume", dict(base=True, text="Base", template="Classic")),
            ("resume", dict(text="Role draft")),
            ("resume", dict(text="Role revision", template="Compact")),
            ("update", dict(stage="Applied", tracking={"priority": "High", "contact": "Recruiter"})),
            ("plan", dict(weekly_topics=1, topic="Python")),
        ]:
            execute(state, Command(session_id="main", action=action, **fields))
        storage.save(state)
        restored = storage.restore("main")
        job = restored.jobs[restored.active]
        self.assertEqual([v["text"] for v in job["versions"]], ["Role draft", "Role revision"])
        self.assertEqual(job["tracking"]["priority"], "High")
        self.assertEqual(job["timeline"][0]["stage"], "Applied")
        self.assertEqual(restored.weekly_topics, 1)
        self.assertTrue(restored.learning_plan)
        self.assertEqual(restored.base_resume["template"], "Classic")
        config.account.set("b" * 64)
        other = storage.restore("main")
        self.assertEqual(other.base_resume, {})
        self.assertFalse(other.jobs)

    def test_vector_cache(self):
        from app import matching
        self.pg.initialize()
        unit = [1.] + [0.] * 383
        other = [0., 1.] + [0.] * 382
        with patch.dict(os.environ, CAREER_MINILM="1"), patch.object(
                matching, "encode", side_effect=[[unit, unit], [other]]) as encode:
            jobs = {"url": "Public job text"}
            self.assertAlmostEqual(matching.similarities("first candidate", jobs)["url"], 1)
            self.assertAlmostEqual(matching.similarities("second candidate", jobs)["url"], 0)
            encode.assert_called_with(["second candidate"])

    async def test_account_scope_and_agent_memory(self):
        self.pg.initialize()
        for key in ("a" * 64, "b" * 64):
            config.account.set(key)
            state = storage.restore("main")
            self.assertFalse(state.jobs)
            state.add({"title": key})
            state.profile = {"role": key}
            state.preferences = {"words": key}
            state.projects = [{"name": key}]
            state.history = [{"score": 8}]
            state.letters = [{"text": key}]
            state.transcript = [{"role": "bot", "text": key}]
            storage.save(state)
            chat = self.pg.memory("main")
            self.assertEqual(await chat.get_items(), [])
            await chat.add_items([{"role": "user", "content": key}])
        config.account.set("a" * 64)
        state = storage.restore("main")
        self.assertEqual(state.vacancy["title"], "a" * 64)
        self.assertEqual(state.letters[0]["text"], "a" * 64)
        self.assertEqual(state.history, [{"score": 8}])
        self.assertEqual(state.profile["role"], "a" * 64)
        self.assertEqual(state.preferences["words"], "a" * 64)
        state.transcript.clear()
        state.jobs[state.active]["stage"] = "Interview"
        storage.save(state)
        restored = storage.restore("main")
        self.assertEqual(restored.transcript, [])
        self.assertEqual(restored.jobs[state.active]["stage"], "Interview")
        self.assertEqual((await self.pg.memory("main").get_items())[0]["content"], "a" * 64)

    async def test_import_rollback_and_restart(self):
        owner = "a" * 64
        config.account.set(owner)
        folder = Path(config.DATABASE_ROOT) / owner
        folder.mkdir(parents=True)
        config.data_dir().mkdir(parents=True)
        with patch.object(config, "USE_POSTGRES", False):
            state = AppState("main")
            state.add({"title": "Migrated"})
            storage.save(state)
        with closing(sqlite3.connect(config.data_dir() / "workspace.db")) as db:
            db.execute("CREATE TABLE ignored_copy(id integer)")
        # A malformed second file must roll back even successful first imports.
        bad = folder / "memory.db"
        bad.write_bytes(b"invalid database")
        with self.assertRaises(sqlite3.DatabaseError):
            self.pg.initialize()
        with self.pg.engine().connect() as conn:
            self.assertIsNone(conn.scalar(text("SELECT to_regclass('workspaces')")))
        bad.unlink()
        self.pg.initialize()
        restored = storage.restore("main")
        self.assertEqual(restored.vacancy, state.vacancy)
        restored.language = "Polish"
        storage.save(restored)
        self.pg.initialize()
        self.assertEqual(storage.restore("main").language, "Polish")
        with self.pg.engine().begin() as conn:
            self.pg.upgrade(conn, downgrade=True)
            self.assertIsNone(conn.scalar(text("SELECT to_regclass('workspaces')")))
            self.pg.upgrade(conn)

    def test_authenticated_api_reopens_same_account_only(self):
        from fastapi.testclient import TestClient
        from app import server
        alice = {"Authorization": "Bearer fixture-a"}
        bob = {"Authorization": "Bearer fixture-b"}
        with patch.object(server.auth, "verify", side_effect=lambda token: token), \
                patch.object(server, "prepare_workspace"), patch.dict(server.STATES, clear=True):
            with TestClient(server.app) as client:
                self.assertEqual(client.get("/api/state?session_id=shared").status_code, 401)
                result = client.post("/api/workspace", headers=alice, json={
                    "session_id": "shared", "action": "language", "text": "German"})
                self.assertEqual(result.status_code, 200)
            server.STATES.clear()
            with TestClient(server.app) as client:
                self.assertEqual(client.get("/api/state?session_id=shared", headers=bob).json()["language"], "English")
                self.assertEqual(client.get("/api/state?session_id=new", headers=alice).json()["language"], "German")
