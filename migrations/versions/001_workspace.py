from alembic import op

revision = "001"
down_revision = None


def upgrade():
    op.execute("CREATE TABLE workspace (sid TEXT PRIMARY KEY, body TEXT NOT NULL)")


def downgrade():
    op.drop_table("workspace")
