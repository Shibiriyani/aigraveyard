"""Helper: migrations are written as plain SQL files (readable, reviewable) and run by Alembic."""
from pathlib import Path

from alembic import op

SQL_DIR = Path(__file__).parent / "sql"


def run_sql_file(name: str) -> None:
    # Run through the raw driver cursor with no parameters, so '%' in PL/pgSQL
    # (e.g. RAISE '... %') is not mistaken for a bind placeholder.
    raw = op.get_bind().connection.driver_connection
    with raw.cursor() as cur:
        cur.execute((SQL_DIR / name).read_text())
