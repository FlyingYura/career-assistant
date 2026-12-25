"""Initial PostgreSQL schema, independent of the old SQLite revision chain."""
from alembic import op

revision = "pg001"
down_revision = None


def upgrade():
    op.execute("""CREATE TABLE users (
        account text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now()
    )""")
    op.execute("""CREATE TABLE workspaces (
        id bigserial PRIMARY KEY, account text NOT NULL REFERENCES users(account),
        sid text NOT NULL, language text NOT NULL, active text NOT NULL, chat_id text NOT NULL,
        context jsonb NOT NULL, UNIQUE(account, sid)
    )""")
    op.execute("""CREATE TABLE applications (
        workspace_id bigint REFERENCES workspaces(id) ON DELETE CASCADE,
        job_id text NOT NULL, position integer NOT NULL, stage text NOT NULL, notes text NOT NULL,
        vacancy jsonb NOT NULL, report jsonb, plan jsonb, details jsonb NOT NULL,
        PRIMARY KEY(workspace_id, job_id)
    )""")
    op.execute("CREATE INDEX applications_stage ON applications (workspace_id, stage)")
    for table in ("github_repositories", "cover_letters", "interview_answers", "messages"):
        op.execute(f"""CREATE TABLE {table} (
            workspace_id bigint REFERENCES workspaces(id) ON DELETE CASCADE,
            position integer NOT NULL, payload jsonb NOT NULL,
            PRIMARY KEY(workspace_id, position)
        )""")
    # SQLAlchemySession uses these names and writes only the namespaced session ID.
    op.execute("""CREATE TABLE agent_sessions (
        session_id text PRIMARY KEY,
        account text GENERATED ALWAYS AS (split_part(session_id, ':', 1)) STORED REFERENCES users(account),
        created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
    )""")
    op.execute("""CREATE TABLE agent_messages (
        id bigserial PRIMARY KEY, session_id text NOT NULL REFERENCES agent_sessions(session_id) ON DELETE CASCADE,
        message_data text NOT NULL, created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
    )""")
    op.execute("CREATE INDEX idx_agent_messages_session_id ON agent_messages(session_id, id)")
    op.execute("""CREATE TABLE sqlite_imports (
        account text NOT NULL REFERENCES users(account), filename text NOT NULL,
        records bigint NOT NULL, imported_at timestamptz DEFAULT now(),
        PRIMARY KEY(account, filename)
    )""")


def downgrade():
    for table in ("sqlite_imports", "agent_messages", "agent_sessions", "messages", "interview_answers",
                  "cover_letters", "github_repositories", "applications", "workspaces", "users"):
        op.drop_table(table)
