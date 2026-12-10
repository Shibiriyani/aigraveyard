"""
Abuse prevention and HTTP hardening.

* Sliding-window rate limiter (in memory, per process). Adequate for a single-instance
  portfolio deployment; a multi-instance deployment should move counters to Redis or
  the database (documented in docs/security-review.md).
* Request body size limit, security headers, no-store caching for API responses.
* A catch-all 500 handler that never leaks stack traces or SQL to the client.
"""

from __future__ import annotations

import hashlib
import logging
import threading
import time
import uuid
from collections import defaultdict, deque

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import settings
from app.errors import AppError

log = logging.getLogger("aigraveyard")


class TooManyRequests(AppError):
    status_code = 429

    def __init__(self, message: str, retry_after: int):
        super().__init__(message)
        self.retry_after = retry_after


class ServiceUnavailable(AppError):
    status_code = 503


class RateLimiter:
    """Sliding-window counter: at most `limit` hits per `window` seconds per key."""

    def __init__(self, max_keys: int = 50_000):
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        self._max_keys = max_keys

    def hit(self, key: str, limit: int, window: float) -> int:
        """Record a hit. Returns 0 if allowed, otherwise seconds until a slot frees up."""
        now = time.monotonic()
        with self._lock:
            if len(self._hits) > self._max_keys:          # bound memory under key-spraying
                self._prune(now, window)
            q = self._hits[key]
            while q and q[0] <= now - window:
                q.popleft()
            if len(q) >= limit:
                return max(1, int(q[0] + window - now) + 1)
            q.append(now)
            return 0

    def _prune(self, now: float, window: float) -> None:
        for k in [k for k, q in self._hits.items() if not q or q[-1] <= now - window]:
            del self._hits[k]
        if len(self._hits) > self._max_keys:               # still too many: drop oldest half
            for k in sorted(self._hits, key=lambda k: self._hits[k][-1])[: len(self._hits) // 2]:
                del self._hits[k]

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


limiter = RateLimiter()


def client_ip(request: Request) -> str:
    if settings.trust_proxy_headers:
        fwd = request.headers.get("x-forwarded-for")
        if fwd:
            return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _key(prefix: str, value: str) -> str:
    return prefix + ":" + hashlib.sha256(value.encode()).hexdigest()[:24]   # never keep raw tokens/IPs


def enforce(prefix: str, identity: str, limit: int, window: float, message: str) -> None:
    wait = limiter.hit(_key(prefix, identity), limit, window)
    if wait:
        raise TooManyRequests(message, wait)


class HardeningMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        if path.startswith("/api"):
            length = request.headers.get("content-length")
            if length and length.isdigit() and int(length) > settings.max_body_bytes:
                return JSONResponse(status_code=413, content={"detail": [
                    f"Request body too large (limit {settings.max_body_bytes // 1024} KB)."]})
            identity = request.headers.get("x-workspace-token") or client_ip(request)
            wait = limiter.hit(_key("all", identity), settings.rate_limit_per_minute, 60)
            if wait:
                return JSONResponse(status_code=429, headers={"Retry-After": str(wait)},
                                    content={"detail": [f"Too many requests. Try again in {wait} seconds."]})
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        if path.startswith("/api") and "cache-control" not in response.headers:
            response.headers["Cache-Control"] = "no-store"
        return response


def install(app: FastAPI) -> None:
    app.add_middleware(HardeningMiddleware)

    @app.exception_handler(TooManyRequests)
    async def _too_many(_: Request, exc: TooManyRequests):
        return JSONResponse(status_code=429, headers={"Retry-After": str(exc.retry_after)},
                            content={"detail": exc.messages})

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception):
        ref = uuid.uuid4().hex[:12]
        log.exception("Unhandled error ref=%s path=%s", ref, request.url.path)
        return JSONResponse(status_code=500, content={"detail": [
            f"The server could not complete this request (reference {ref})."]})
