"""
Runtime configuration, read once from environment variables.

Every value has a safe default for local development. In production (APP_ENV=production)
the app refuses to start with an unsafe CORS configuration. Secrets (DATABASE_URL,
AI_API_KEY) are only ever read from the environment and never logged or returned.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field


def _int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except ValueError:
        return default


def _bool(name: str, default: bool) -> bool:
    return os.environ.get(name, str(default)).strip().lower() in ("1", "true", "yes", "on")


@dataclass
class Settings:
    env: str = field(default_factory=lambda: os.environ.get("APP_ENV", "development"))
    cors_origins: list[str] = field(default_factory=lambda: [
        o.strip() for o in os.environ.get("CORS_ORIGINS", "http://localhost:3000").split(",") if o.strip()])
    # Only enable when the API sits behind a proxy you control (it sets X-Forwarded-For).
    trust_proxy_headers: bool = field(default_factory=lambda: _bool("TRUST_PROXY_HEADERS", False))
    enable_api_docs: bool = field(default_factory=lambda: _bool("ENABLE_API_DOCS", True))

    # Abuse limits (requests per window). In-memory, per process: see docs/security-review.md.
    rate_limit_per_minute: int = field(default_factory=lambda: _int("RATE_LIMIT_PER_MINUTE", 300))
    demo_sessions_per_ip_per_hour: int = field(default_factory=lambda: _int("DEMO_SESSIONS_PER_IP_PER_HOUR", 10))
    demo_sessions_global_per_hour: int = field(default_factory=lambda: _int("DEMO_SESSIONS_GLOBAL_PER_HOUR", 300))
    max_active_demo_workspaces: int = field(default_factory=lambda: _int("MAX_ACTIVE_DEMO_WORKSPACES", 2000))
    demo_ttl_days: int = field(default_factory=lambda: _int("DEMO_TTL_DAYS", 7))
    reports_per_hour: int = field(default_factory=lambda: _int("REPORTS_PER_HOUR", 60))
    assistant_per_hour: int = field(default_factory=lambda: _int("ASSISTANT_PER_HOUR", 20))
    max_body_bytes: int = field(default_factory=lambda: _int("MAX_BODY_BYTES", 64 * 1024))

    # Per-workspace resource caps
    max_initiatives: int = field(default_factory=lambda: _int("MAX_INITIATIVES_PER_WORKSPACE", 100))
    max_scenarios: int = field(default_factory=lambda: _int("MAX_SCENARIOS_PER_INITIATIVE", 10))
    max_runs_per_initiative: int = field(default_factory=lambda: _int("MAX_EVALUATIONS_PER_INITIATIVE", 200))

    # Optional AI assistant. Empty key = feature disabled; the rest of the app is unaffected.
    ai_provider: str = field(default_factory=lambda: os.environ.get("AI_PROVIDER", "anthropic"))
    ai_api_key: str = field(default_factory=lambda: os.environ.get("AI_API_KEY", ""), repr=False)
    ai_model: str = field(default_factory=lambda: os.environ.get("AI_MODEL", "claude-sonnet-5-5"))
    ai_base_url: str = field(default_factory=lambda: os.environ.get("AI_BASE_URL", ""))
    ai_timeout_seconds: int = field(default_factory=lambda: _int("AI_TIMEOUT_SECONDS", 45))

    @property
    def is_production(self) -> bool:
        return self.env == "production"

    @property
    def ai_enabled(self) -> bool:
        return bool(self.ai_api_key)

    def validate(self) -> None:
        if self.is_production:
            if not self.cors_origins or "*" in self.cors_origins:
                raise RuntimeError("In production, CORS_ORIGINS must list explicit origins (no '*').")
            if any(o.startswith("http://") and "localhost" not in o for o in self.cors_origins):
                raise RuntimeError("In production, CORS_ORIGINS must use https.")
            if "DATABASE_URL" not in os.environ:
                raise RuntimeError("DATABASE_URL must be set in production.")


settings = Settings()
