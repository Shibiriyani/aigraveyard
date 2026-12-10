# AIgraveyard API (FastAPI). Small, non-root, reproducible image.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 APP_ENV=production
WORKDIR /app

COPY backend/requirements.txt .
RUN pip install -r requirements.txt

# The seed data lives at the repository root (database/seed); the app expects it at ../database.
COPY backend/ /app/
COPY database/seed /database/seed

RUN useradd --create-home --uid 10001 appuser
USER appuser

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD python -c "import urllib.request,os; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\",\"8000\")}/health', timeout=4)"
CMD ["sh", "scripts/start.sh"]
