#!/bin/sh
# Production entrypoint: apply migrations, then serve.
# Migrations run as MIGRATION_DATABASE_URL if set (schema owner), otherwise DATABASE_URL.
set -e
echo "Applying database migrations..."
alembic upgrade head
echo "Starting API on port ${PORT:-8000}"
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --proxy-headers --forwarded-allow-ips="*" --workers "${WEB_CONCURRENCY:-1}"
