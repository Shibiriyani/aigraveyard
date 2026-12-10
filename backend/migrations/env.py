from alembic import context
from sqlalchemy import create_engine

from app.db.session import database_url

config = context.config


def run_migrations_online() -> None:
    # MIGRATION_DATABASE_URL lets migrations run as the schema-owner role while the app
    # itself connects as a least-privilege role (see database/roles_*.sql).
    import os
    url = config.attributes.get("database_url") or os.environ.get("MIGRATION_DATABASE_URL") and \
        database_url(os.environ["MIGRATION_DATABASE_URL"]) or database_url()
    engine = create_engine(url)
    with engine.connect() as connection:
        context.configure(connection=connection, transaction_per_migration=True)
        with context.begin_transaction():
            context.run_migrations()
    engine.dispose()


run_migrations_online()
