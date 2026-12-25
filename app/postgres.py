"""Account-scoped ORM persistence and PostgreSQL connection lifecycle."""
from dataclasses import fields
from functools import lru_cache
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import URL, create_engine, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.orm import Session
from sqlalchemy.exc import OperationalError

from . import config
from .models import Application, Interview, Letter, Message, Repository, User, Workspace
from .state import AppState

LISTS = {"projects": Repository, "letters": Letter, "history": Interview, "transcript": Message}
SCALARS = ("language", "active", "chat_id")


def url():
    if config.PG_URL:
        return config.PG_URL
    return URL.create("postgresql+psycopg", username="copilot", host="postgres",
                      password=Path(config.PG_PASSWORD_FILE).read_text().strip(), database="career")


@lru_cache
def engine():
    return create_engine(url(), pool_pre_ping=True, hide_parameters=True)


@lru_cache
def async_engine():
    return create_async_engine(url(), pool_pre_ping=True, hide_parameters=True)


def upgrade(connection, *, downgrade=False):
    settings = Config()
    migrations = config.ROOT / "migrations"
    settings.set_main_option("script_location", str(migrations))
    settings.set_main_option("path_separator", "os")
    settings.set_main_option("version_locations", str(migrations / "postgres"))
    settings.attributes["connection"] = connection
    if downgrade:
        command.downgrade(settings, "base")
    else:
        command.upgrade(settings, "head")


def initialize():
    from .sqlite_import import import_all
    with engine().begin() as conn:
        conn.execute(text("SELECT pg_advisory_xact_lock(714820941)"))
        upgrade(conn)
        with Session(conn) as db, db.begin():
            import_all(db)


def account():
    return config.account.get() or "legacy"


def ensure_user(db, owner):
    db.execute(insert(User).values(account=owner).on_conflict_do_nothing())


def memory(sid):
    from agents.extensions.memory.sqlalchemy_session import SQLAlchemySession
    return SQLAlchemySession(session_id=f"{account()}:{sid}", engine=async_engine())


def payload(state):
    return {f.name: getattr(state, f.name) for f in fields(state) if f.name not in ("busy", "emit")}


def workspace(db, owner, sid):
    return db.scalar(select(Workspace).filter_by(account=owner, sid=sid))


def rows(db, model, wid):
    return db.scalars(select(model).filter_by(workspace_id=wid).order_by(model.position))


def read_state(db, owner, sid):
    ws = workspace(db, owner, sid)
    if ws is None:
        return AppState(session_id=sid)
    data = dict(ws.context, session_id=sid, **{name: getattr(ws, name) for name in SCALARS})
    data["jobs"] = {
        job.job_id: dict(job.details, vacancy=job.vacancy, stage=job.stage, notes=job.notes,
                         report=job.report, plan=job.plan)
        for job in rows(db, Application, ws.id)
    }
    for name, model in LISTS.items():
        data[name] = [item.payload for item in rows(db, model, ws.id)]
    return AppState(**data)


def write_state(db, owner, state):
    ws = workspace(db, owner, state.session_id)
    if ws is None:
        ws = Workspace(account=owner, sid=state.session_id)
        db.add(ws)
    data = payload(state)
    for name in SCALARS:
        setattr(ws, name, data.pop(name))
    ws.context = {k: v for k, v in data.items() if k not in LISTS and k not in ("session_id", "jobs")}
    db.flush()
    existing = {item.job_id: item for item in rows(db, Application, ws.id)}
    for pos, (key, job) in enumerate(state.jobs.items()):
        row = existing.pop(key, None)
        if row is None:
            row = Application(workspace_id=ws.id, job_id=key)
            db.add(row)
        row.position = pos
        details = job.copy()
        row.vacancy = details.pop("vacancy")
        row.stage = details.pop("stage")
        row.notes = details.pop("notes", "")
        row.report = details.pop("report", None)
        row.plan = details.pop("plan", None)
        row.details = details
    for stale in existing.values():
        db.delete(stale)
    for name, model in LISTS.items():
        entries = {item.position: item for item in rows(db, model, ws.id)}
        for pos, value in enumerate(data[name]):
            item = entries.pop(pos, None)
            if item is None:
                item = model(workspace_id=ws.id, position=pos)
                db.add(item)
            item.payload = value
        for stale in entries.values():
            db.delete(stale)
    db.flush()


def restore(sid):
    with Session(engine()) as db, db.begin():
        ensure_user(db, account())
        return read_state(db, account(), sid)


def save(state):
    with Session(engine()) as db, db.begin():
        ensure_user(db, account())
        write_state(db, account(), state)
