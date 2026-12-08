"""Phase 3A: workspaces, archiving, revenue margin, snapshots"""
from migrations.sqlfile import run_sql_file

revision = "0002_phase3a"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    run_sql_file("0002_phase3a.sql")


def downgrade() -> None:
    run_sql_file("0002_phase3a_down.sql")
