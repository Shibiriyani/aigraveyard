"""Initial schema (v0.1)"""
from migrations.sqlfile import run_sql_file

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    run_sql_file("0001_initial.sql")


def downgrade() -> None:
    run_sql_file("0001_initial_down.sql")
