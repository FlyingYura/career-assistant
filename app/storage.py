import json
import sqlite3
from contextlib import closing
from dataclasses import fields
from functools import lru_cache

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, URL

from . import config
from .state import AppState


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
    with closing(sqlite3.connect(database(config.DATA_DIR))) as db:
        row = db.execute("SELECT body FROM workspace WHERE sid=?", (sid,)).fetchone()
    return AppState(**json.loads(row[0])) if row else AppState(session_id=sid)


def save(state):
    state.snapshot()
    body = {f.name: getattr(state, f.name) for f in fields(state) if f.name not in ("busy", "emit")}
    with closing(sqlite3.connect(database(config.DATA_DIR))) as db, db:
        db.execute("INSERT OR REPLACE INTO workspace VALUES (?, ?)", (state.session_id, json.dumps(body)))
