# Security Review

**Date:** December 10, 2026. **Scope:** FastAPI backend, Next.js frontend, PostgreSQL schema, dependencies, deployment configuration.
**Method:** code review against each item below, with an automated test or a manual check as evidence wherever possible. This is a self-review by the developer, not an independent penetration test.

## Summary

| Area | Status | Evidence |
|---|---|---|
| Workspace isolation | ✅ Enforced on every query | `test_visitors_cannot_see_or_modify_each_others_data`, `test_exports_are_workspace_scoped`, `test_assistant_never_sees_other_workspaces`, E2E with two browser contexts |
| API authorization | ✅ Token required for all workspace data | `test_requests_without_or_with_bad_token_are_rejected` |
| Input validation | ✅ Three layers (Pydantic, engine, database CHECKs) | 10 parametrised invalid-payload tests; `constraint_checks.sql` |
| SQL injection | ✅ No string-built SQL from user input | `test_sql_injection_attempts_are_inert`; code review |
| Cross-site scripting | ✅ React escaping, no user HTML, CSP | Code review; CSP header verified |
| Rate limiting | ✅ In-memory, per process | `test_general_rate_limit`, `test_report_rate_limit` |
| Demo creation limits | ✅ Per IP, global per hour, cap on active workspaces | `test_demo_session_limit_per_ip`, `test_active_demo_capacity` |
| Secret management | ✅ Environment only; repository scan clean | §8 |
| Dependency vulnerabilities | ✅ None known at review time | `pip-audit`: no known vulnerabilities; `npm audit`: 0 vulnerabilities |
| Database permissions | ✅ Least-privilege role scripts, tested | §10 |
| Error handling | ✅ No stack traces or SQL in responses | `test_unexpected_errors_do_not_leak_details` |
| Production CORS | ✅ Explicit https origins, refuses `*` | `test_production_config_rejects_unsafe_cors`; preflight check |
| Resource consumption | ✅ Body size, per-workspace caps, report and assistant limits | `test_body_size_limit`, `test_initiative_cap`, `test_scenario_cap` |

## 1. Workspace isolation

- Each demo visitor's data lives in its own `organizations` row (a workspace). Every service function loads data through `initiatives.get(session, org, id)`, which compares `organization_id`; list, portfolio, compare, report and assistant queries all filter by `organization_id`.
- Another workspace's ids return **404, not 403**, so attackers cannot probe whether an id exists.
- Workspace tokens are 256-bit random values (`secrets.token_urlsafe(32)`). Only their SHA-256 hash is stored, so a database leak does not reveal usable tokens.
- **Residual risk:** the token is kept in the browser's `localStorage`. Any XSS on the origin could read it. This is mitigated by the CSP and the absence of user-supplied HTML (§5). The impact is limited to one demo workspace of fictional data.

## 2. API authorization

- Workspace endpoints depend on `get_workspace`, which rejects missing, unknown or expired tokens with 401. Public endpoints: health checks, creating a demo session, assistant status, methodology reference and the stateless calculators (no stored data).
- There are no user accounts yet, so there are no roles or privilege levels inside a workspace. Real multi-user deployments need authentication (planned: Supabase Auth JWTs verified in FastAPI).

## 3. Input validation

- **Boundary:** Pydantic models with `extra="forbid"`, length limits on every text field, numeric ranges, enumerations, a de-duplicated technology list, unique risk categories and an allow-list of sort columns.
- **Engine:** re-validates every financial and scoring input (it is also used directly by scripts).
- **Database:** CHECK constraints, partial unique indexes and the deferred weights-total trigger are the last line of defence.

## 4. SQL injection

All queries are built with SQLAlchemy expressions and bound parameters. User text appears in queries only as bound values (e.g. `ILIKE :pattern`). Sort columns come from a fixed dictionary, never from raw input. The migration helper executes only SQL files shipped in the repository. Verified by a test that sends `' OR 1=1; DROP TABLE …` as a search term.

## 5. Cross-site scripting

- React escapes all rendered text. The only `dangerouslySetInnerHTML` is a static theme script with no user input.
- AI assistant output is rendered as **plain text** (`white-space: pre-wrap`), never as HTML or Markdown.
- PDF reports escape user text before ReportLab's markup parser (`reports.esc`).
- CSV exports prefix cells starting with `= + - @` with `'`, so spreadsheet formula injection is neutralised (`test_csv_neutralises_formula_injection`).
- The web app sends a Content-Security-Policy: `default-src 'self'`, `connect-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`. **Limitation:** `script-src` includes `'unsafe-inline'`, which Next.js's inline bootstrap needs without a nonce setup. A nonce-based CSP via Next.js middleware would remove it (future work).
- The API sends `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` and `Cache-Control: no-store`. The web app adds HSTS in production.

## 6. Rate limiting and demo abuse

| Limit | Default | Key |
|---|---|---|
| All API requests | 300 per minute | workspace token, or client IP |
| Demo sessions | 10 per hour per IP; 300 per hour globally | client IP; global |
| Active demo workspaces | 2,000 | database count |
| Reports | 60 per hour | workspace |
| Assistant | 20 per hour | workspace (only when enabled) |
| Request body | 64 KB | per request |
| Initiatives / scenarios / saved evaluations | 100 per workspace / 10 per initiative / 200 per initiative | database count |

Expired demo workspaces (7-day sliding expiry) are deleted whenever a new demo is created, and on demand with `python -m app.cli purge-expired`.

**Known limitations:**
- Counters are **in memory per process**. They reset on restart and are not shared across instances. That is fine for a single free-tier instance; a scaled deployment should move them to Redis or PostgreSQL.
- Behind proxies, per-IP limits depend on `X-Forwarded-For` (`TRUST_PROXY_HEADERS=true`). A client can spoof that header to dodge the **per-IP** limit. The **global** hourly limit and the active-workspace cap cannot be bypassed this way and bound the worst case. Requests also arrive through the Vercel proxy, so the IP seen may be the proxy's; in that case the global caps are the effective protection.

## 7. Error handling

- Application errors map to 400/401/404/409/413/422/429/503 with `{"detail": [messages]}`.
- Unexpected exceptions return 500 with a generic message and a short reference id. The full exception is logged server-side only.
- Database integrity errors map to 409 with a safe message. Raw constraint names appear only for unanticipated cases; no data values are echoed.

## 8. Secret management

- Secrets (`DATABASE_URL`, `MIGRATION_DATABASE_URL`, `AI_API_KEY`) are read from environment variables only. `AI_API_KEY` is excluded from the settings `repr`, never logged and never returned by any endpoint (assistant status reports only enabled, provider and model).
- `.env` and `.env.*` are git-ignored; only `.env.example` files with placeholders are committed.
- The frontend never holds a secret: `BACKEND_URL` is used only by the server-side rewrite.
- **Repository scan (December 10, 2026):** a search for private keys, cloud key patterns, `sk-` and `ghp_` tokens and password assignments found only documented placeholders: the CI database password `postgres` for a throwaway container, the stub key `ci-stub-not-a-secret`, and the local-development default `aigraveyard:aigraveyard`, which is documented as development-only.

## 9. Dependencies

- Backend dependencies are pinned to exact versions verified by the test suite (`requirements.txt`, `requirements-dev.txt`). A clean virtual environment built from the pins passed all 130 backend tests.
- **SQLAlchemy:** `>=2.1` is required, because the latest-evaluation query uses `sqlalchemy.dialects.postgresql.distinct_on`, added in 2.1 (2.0 only supported the deprecated `select().distinct(column)` form). Pinned to 2.1.10. `distinct_on` is PostgreSQL-specific; the app supports only PostgreSQL by design.
- Frontend dependencies are pinned to exact versions, with a lockfile.
- `pip-audit -r requirements.txt` found no known vulnerabilities; `npm audit` found 0. Both run in CI on every push. Results reflect the advisory databases on the review date.

## 10. Database access permissions

`database/roles_bootstrap.sql` and `database/roles_grants.sql` create a schema-owner migrator role and a runtime app role limited to SELECT/INSERT/UPDATE/DELETE. Reference tables and `alembic_version` are read-only for the app. Tested locally: the full app works as the restricted role, and `DROP TABLE`, `CREATE TABLE`, writes to `evaluation_criteria` and writes to `alembic_version` are all denied.

## 11. Production CORS

Browsers reach the API through the Next.js proxy (same origin), so CORS is only relevant for direct API calls. `CORS_ORIGINS` must list explicit `https` origins; in production the app refuses to start with `*`, an empty list or a non-localhost `http` origin. Credentials are not allowed; methods and headers are explicit. Verified: a preflight from an unlisted origin receives no `Access-Control-Allow-Origin`.

## 12. AI-specific risks

See [responsible-ai.md](responsible-ai.md). In short: the assistant is off without a key. It receives only the current workspace's saved results, user text is fenced as data, its output is plain text, and every number it quotes is checked against the evaluation data.

## Open items

- [ ] Nonce-based CSP to remove `'unsafe-inline'` from `script-src`.
- [ ] Shared rate-limit store (Redis or PostgreSQL) before running more than one API instance.
- [ ] Real authentication and per-user roles before any non-demo use.
- [ ] Independent review or penetration test before handling real company data.
- [ ] Docker image scan (e.g. Trivy) in CI.
