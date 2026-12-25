"""Cache public job embeddings only. The database owner provisions pgvector."""
from alembic import op

revision = "pg002"
down_revision = "pg001"


def upgrade():
    op.execute("""CREATE TABLE vacancy_embeddings (
        digest text PRIMARY KEY, embedding vector(384) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
    )""")


def downgrade():
    op.execute("DROP TABLE vacancy_embeddings")
