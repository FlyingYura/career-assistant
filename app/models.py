"""PostgreSQL models. Workspace IDs are resolved only within the authenticated account."""
from sqlalchemy import BigInteger, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    # Existing Firebase UID digest, or the reserved local owner namespace.
    account: Mapped[str] = mapped_column(primary_key=True)


class Workspace(Base):
    __tablename__ = "workspaces"
    __table_args__ = (UniqueConstraint("account", "sid"),)
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    account: Mapped[str] = mapped_column(ForeignKey("users.account"))
    sid: Mapped[str]
    language: Mapped[str]
    active: Mapped[str]
    chat_id: Mapped[str]
    context: Mapped[dict] = mapped_column(JSONB)


class Application(Base):
    __tablename__ = "applications"
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), primary_key=True)
    job_id: Mapped[str] = mapped_column(primary_key=True)
    position: Mapped[int]
    stage: Mapped[str]
    notes: Mapped[str]
    vacancy: Mapped[dict] = mapped_column(JSONB)
    report: Mapped[dict | None] = mapped_column(JSONB(none_as_null=True))
    plan: Mapped[list | None] = mapped_column(JSONB(none_as_null=True))
    details: Mapped[dict] = mapped_column(JSONB)


class Entry:
    workspace_id: Mapped[int] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), primary_key=True)
    position: Mapped[int] = mapped_column(primary_key=True)
    payload: Mapped[dict] = mapped_column(JSONB)


class Repository(Entry, Base):
    __tablename__ = "github_repositories"


class Letter(Entry, Base):
    __tablename__ = "cover_letters"


class Interview(Entry, Base):
    __tablename__ = "interview_answers"


class Message(Entry, Base):
    __tablename__ = "messages"
