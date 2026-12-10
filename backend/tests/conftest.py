"""
Integration-test setup.

Tests marked `integration` run against a REAL PostgreSQL database built with the
same Alembic migrations as production. Set TEST_DATABASE_URL to point at a
disposable database (it is wiped). If it is not set or not reachable, integration
tests are skipped and the pure engine tests still run.
"""

import os

import pytest

TEST_URL = os.environ.get("TEST_DATABASE_URL",
                          "postgresql+psycopg://aigraveyard:aigraveyard@localhost:5432/aigraveyard_test")
os.environ["DATABASE_URL"] = TEST_URL          # must happen before the app creates its engine
# Generous limits for the suite; dedicated tests lower them explicitly.
for _k, _v in {"DEMO_SESSIONS_PER_IP_PER_HOUR": "100000", "DEMO_SESSIONS_GLOBAL_PER_HOUR": "100000",
               "RATE_LIMIT_PER_MINUTE": "100000", "REPORTS_PER_HOUR": "100000", "ASSISTANT_PER_HOUR": "100000",
               "MAX_ACTIVE_DEMO_WORKSPACES": "100000", "AI_API_KEY": ""}.items():
    os.environ[_k] = _v


def _database_available() -> bool:
    try:
        import psycopg
        dsn = TEST_URL.replace("postgresql+psycopg://", "postgresql://")
        admin = dsn.rsplit("/", 1)[0] + "/postgres"
        name = dsn.rsplit("/", 1)[1]
        with psycopg.connect(admin, autocommit=True, connect_timeout=3) as conn:
            conn.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')
            conn.execute(f'CREATE DATABASE "{name}"')
        return True
    except Exception:
        return False


@pytest.fixture(scope="session")
def migrated_db():
    if not _database_available():
        pytest.skip("PostgreSQL test database not available (set TEST_DATABASE_URL).")
    from alembic import command
    from alembic.config import Config
    cfg = Config(os.path.join(os.path.dirname(__file__), "..", "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(os.path.dirname(__file__), "..", "migrations"))
    command.upgrade(cfg, "head")
    yield TEST_URL


@pytest.fixture
def client(migrated_db):
    from fastapi.testclient import TestClient
    from app.main import app
    return TestClient(app)


@pytest.fixture
def ws(client):
    """A fresh, isolated demo workspace. Returns (client, headers)."""
    token = client.post("/api/demo/session").json()["token"]
    return client, {"X-Workspace-Token": token}


@pytest.fixture(autouse=True)
def _reset_rate_limits():
    from app.security import limiter
    limiter.reset()
    yield
    limiter.reset()
