import json
import sqlite3
from contextlib import closing
from dataclasses import fields
from functools import lru_cache
from pathlib import Path
from threading import Lock

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, URL

from . import config
from .state import AppState


_migration_lock = Lock()


def database_dir():
    """Seed a native Docker volume once, keeping the bind-mounted originals."""
    source = config.data_dir()
    if not config.DATABASE_ROOT:
        return source
    folder = Path(config.DATABASE_ROOT) / (config.account.get() or "legacy")
    with _migration_lock:
        folder.mkdir(parents=True, exist_ok=True)
        for name in ("workspace.db", "memory.db"):
            old, dest = source / name, folder / name
            if dest.exists() or not old.is_file():
                continue
            staging = dest.with_suffix(".tmp")
            with closing(sqlite3.connect(old.resolve().as_uri() + "?mode=ro", uri=True)) as original, \
                    closing(sqlite3.connect(staging)) as copy:
                original.backup(copy)
                if copy.execute("PRAGMA quick_check").fetchone() != ("ok",):
                    raise sqlite3.DatabaseError("Workspace copy failed integrity check")
            staging.replace(dest)
    return folder


@lru_cache
def database(folder):
    path = folder / "workspace.db"
    engine = create_engine(URL.create("sqlite", database=str(path)))
    settings = Config()
    settings.set_main_option("script_location", str(config.ROOT / "migrations"))
    with engine.begin() as connection:
        settings.attributes["connection"] = connection
        command.upgrade(settings, "head")
    engine.dispose()
    return path


def restore(sid):
    if config.USE_POSTGRES:
        from . import postgres
        return postgres.restore(sid)
    with closing(sqlite3.connect(database(database_dir()))) as db:
        row = db.execute("SELECT body FROM workspace WHERE sid=?", (sid,)).fetchone()
    return AppState(**json.loads(row[0])) if row else AppState(session_id=sid)


def save(state):
    state.snapshot()
    if config.USE_POSTGRES:
        from . import postgres
        return postgres.save(state)
    body = {f.name: getattr(state, f.name) for f in fields(state) if f.name not in ("busy", "emit")}
    with closing(sqlite3.connect(database(database_dir()))) as db, db:
        db.execute("INSERT OR REPLACE INTO workspace VALUES (?, ?)", (state.session_id, json.dumps(body)))
