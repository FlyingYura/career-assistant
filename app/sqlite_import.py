"""One-way SQLite bootstrap. All data and completion markers share one PG transaction."""
import json
import logging
import re
import shutil
import sqlite3
import tempfile
from contextlib import closing, contextmanager
from pathlib import Path

from sqlalchemy import text

from . import config, postgres
from .state import AppState

log = logging.getLogger("uvicorn.error")


def sources():
    # Only known live directories. Do not scan dated backups or Chroma files.
    folders = {"legacy": [config.DATA_DIR]}
    for path in (config.DATA_DIR / "users").glob("*"):
        if re.fullmatch("[a-f0-9]{64}", path.name):
            folders[path.name] = [path]
    if config.DATABASE_ROOT:
        for path in Path(config.DATABASE_ROOT).glob("*"):
            if re.fullmatch("legacy|[a-f0-9]{64}", path.name):
                folders.setdefault(path.name, []).insert(0, path)
    for owner, paths in folders.items():
        for name in ("workspace.db", "memory.db"):
            files = [folder / name for folder in paths if (folder / name).is_file()]
            if files:
                yield owner, files[0]


def workspaces(db, source, owner):
    count = 0
    for sid, body in source.execute("SELECT sid, body FROM workspace"):
        state = AppState(**json.loads(body))
        if sid != state.session_id or postgres.workspace(db, owner, sid) is not None:
            raise ValueError("Workspace identity conflict during SQLite import")
        postgres.write_state(db, owner, state)
        db.expire_all()
        restored = postgres.read_state(db, owner, sid)
        if postgres.payload(restored) != postgres.payload(state) or list(restored.jobs) != list(state.jobs):
            raise ValueError("Workspace migration verification failed")
        count += 1
    return count


def conversations(db, source, owner):
    count = 0
    for sid, created, updated in source.execute("SELECT session_id,created_at,updated_at FROM agent_sessions"):
        key = f"{owner}:{sid}"
        db.execute(text("""INSERT INTO agent_sessions(session_id,created_at,updated_at)
                        VALUES (:key,:created,:updated)"""), dict(key=key, created=created, updated=updated))
        rows = [dict(key=key, data=data, created=stamp) for data, stamp in source.execute(
            "SELECT message_data,created_at FROM agent_messages WHERE session_id=? ORDER BY id", (sid,))]
        if rows:
            db.execute(text("""INSERT INTO agent_messages(session_id,message_data,created_at)
                            VALUES (:key,:data,:created)"""), rows)
        values = db.scalars(text("SELECT message_data FROM agent_messages WHERE session_id=:key ORDER BY id"),
                            {"key": key}).all()
        if values != [row["data"] for row in rows]:
            raise ValueError("Agent message migration verification failed")
        count += len(rows)
    if count != source.execute("SELECT count(*) FROM agent_messages").fetchone()[0]:
        raise ValueError("Unassigned agent messages in SQLite")
    return count


@contextmanager
def snapshot_of(path):
    # Windows bind mounts cannot safely mmap SQLite's shared-memory file.
    # Copy the idle DB and its journal together, then rebuild SHM on local disk.
    def stamps():
        result = {}
        for suffix in ("", "-wal", "-journal"):
            file = path.with_name(path.name + suffix)
            if file.exists():
                info = file.stat()
                result[file] = (info.st_size, info.st_mtime_ns)
        return result

    with tempfile.TemporaryDirectory() as tmp:
        before = stamps()
        if path not in before:
            raise FileNotFoundError("Missing SQLite database")
        for file in before:
            shutil.copyfile(file, Path(tmp) / file.name)
        if before != stamps():
            raise RuntimeError("Stop SQLite writers before migrating")
        with closing(sqlite3.connect(Path(tmp) / path.name)) as db:
            if db.execute("PRAGMA quick_check").fetchone() != ("ok",):
                raise ValueError("SQLite integrity check failed")
            yield db


def import_all(db):
    for owner, path in sources():
        params = dict(owner=owner, filename=path.name)
        if db.scalar(text("SELECT 1 FROM sqlite_imports WHERE account=:owner AND filename=:filename"), params):
            continue
        postgres.ensure_user(db, owner)
        with snapshot_of(path) as snapshot:
            reader = workspaces if path.name == "workspace.db" else conversations
            count = reader(db, snapshot, owner)
        db.execute(text("""INSERT INTO sqlite_imports(account,filename,records)
                        VALUES (:owner,:filename,:records)"""), {**params, "records": count})
        log.info("Verified SQLite import of %s (%d records)", path.name, count)
