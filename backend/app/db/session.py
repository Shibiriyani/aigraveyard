"""
Database connection management.

* One SQLAlchemy Engine per process (it owns a connection pool).
* One Session per HTTP request, provided by the `get_session` FastAPI dependency.
  The session commits if the request handler succeeds and rolls back on any error,
  so a failed request never leaves half-written data.
"""

from __future__ import annotations

import os
from collections.abc import Iterator
from functools import lru_cache

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

DEFAULT_URL = "postgresql+psycopg://aigraveyard:aigraveyard@localhost:5432/aigraveyard"


def database_url(raw: str | None = None) -> str:
    url = raw or os.environ.get("DATABASE_URL", DEFAULT_URL)
    # Hosted providers often hand out postgres:// URLs; SQLAlchemy needs the driver name.
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


@lru_cache
def get_engine() -> Engine:
    return create_engine(database_url(), pool_pre_ping=True, pool_size=5, max_overflow=5)


@lru_cache
def _session_factory() -> sessionmaker[Session]:
    return sessionmaker(bind=get_engine(), expire_on_commit=False)


def get_session() -> Iterator[Session]:
    session = _session_factory()()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
