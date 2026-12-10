# Deployment Guide

> **Status:** deployed and verified on December 10, 2026 at **https://aigraveyard.shivanipuram.me** (custom domain on Vercel; the API on Render, the database on Neon). The smoke test in §3.4 passed on the live site: the overview showed the 8 fictional initiatives from the backend; a second visitor got a separate workspace and could not read the first visitor's initiative (404); an initiative was created, evaluated, and its PDF and CSV and the portfolio PDF downloaded; Reset demo restored the 8 samples; the assistant page reported that it is not configured; and the CSP, `X-Frame-Options: DENY` and `nosniff` headers were present. The Docker image is built by CI on GitHub's runners.

## 1. Recommended free setup

```
Browser ──HTTPS──▶ Next.js on Vercel (Hobby)
                     │  /api/* rewritten (server side) ▼
                   FastAPI on Render (free web service)
                     │  TLS
                   PostgreSQL on Neon (free plan)
```

| Part | Host | Why this choice | Limits to know (checked December 10, 2026) |
|---|---|---|---|
| Frontend | [Vercel Hobby](https://vercel.com/docs/plans/hobby) | First-class Next.js support; free | Hobby is restricted to non-commercial, personal use ([fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines)). A personal portfolio fits. |
| API | [Render free web service](https://render.com/docs/free) | Runs Python directly from the repo; free TLS and health checks | Free services spin down after 15 minutes without traffic and take about a minute to wake; the filesystem is ephemeral. |
| Database | [Neon free plan](https://neon.com/docs/introduction/free-plan) | Free plan with no time limit; standard Postgres | 1 GB storage and 100 CU-hours per project per month; compute scales to zero when idle ([Neon FAQ](https://neon.com/faqs/free-plan-limits-and-quotas)). |

**Avoid Render's free Postgres for the demo:** free Render databases [expire 30 days after creation](https://render.com/docs/free#free-postgresql).

Plans change. Re-check each provider's page before relying on these limits.

## 2. Environment variables

### API (Render)

| Variable | Required | Example / default | Notes |
|---|---|---|---|
| `APP_ENV` | yes | `production` | Turns on production checks: the app refuses to start without `DATABASE_URL` or with unsafe CORS. |
| `DATABASE_URL` | yes | `postgresql://app_user:…@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require` | Runtime connection. `postgres://` and `postgresql://` are accepted and converted. |
| `MIGRATION_DATABASE_URL` | no | owner connection string | Used only by `alembic upgrade head` at start-up. Set it when `DATABASE_URL` is a least-privilege role (§5). |
| `CORS_ORIGINS` | yes | `https://your-app.vercel.app` | Comma-separated, `https` only, no `*`. Browsers normally go through the Vercel proxy, so this only matters for direct API calls. |
| `TRUST_PROXY_HEADERS` | recommended | `true` | Reads the client IP from `X-Forwarded-For` (Render sits behind a proxy). See the security review for the trade-off. |
| `ENABLE_API_DOCS` | no | `true` | Serves `/docs`. Set `false` to hide it. |
| `DEMO_TTL_DAYS` | no | `7` | Inactive demo workspaces are deleted after this many days. |
| `DEMO_SESSIONS_PER_IP_PER_HOUR` / `DEMO_SESSIONS_GLOBAL_PER_HOUR` / `MAX_ACTIVE_DEMO_WORKSPACES` | no | `10` / `300` / `2000` | Abuse limits for the public demo. Keep the global caps low enough to fit 1 GB of storage. |
| `RATE_LIMIT_PER_MINUTE`, `REPORTS_PER_HOUR`, `ASSISTANT_PER_HOUR`, `MAX_BODY_BYTES` | no | `300`, `60`, `20`, `65536` | Request limits. |
| `AI_API_KEY` | no | empty | Empty keeps the assistant off. **Everything else works without it.** |
| `AI_PROVIDER`, `AI_MODEL`, `AI_BASE_URL` | no | `anthropic`, `claude-sonnet-5-5`, provider default | `openai` works with any OpenAI-compatible chat-completions endpoint via `AI_BASE_URL`. |
| `PORT` | set by Render | | Read by `scripts/start.sh`. |

### Web app (Vercel)

| Variable | Required | Example | Notes |
|---|---|---|---|
| `BACKEND_URL` | yes | `https://aigraveyard-api.onrender.com` | Server-side only: used by the `/api/*` rewrite. It never reaches the browser. |

No secret ever goes in the frontend. `.env` files are git-ignored; only `.env.example` files are committed.

## 3. Step by step

### 3.1 Database (Neon)
1. Create a Neon project (region near your Render region). Note the **pooled** connection string of the default owner role.
2. *(Optional, recommended)* create least-privilege roles (§5).

### 3.2 API (Render)
1. Push the repository to GitHub.
2. In Render: **New → Blueprint** and select the repository. `render.yaml` creates the `aigraveyard-api` web service (root directory `backend`, start command `sh scripts/start.sh`, health check `/health`).
3. Enter the secret values Render asks for (`DATABASE_URL`, `CORS_ORIGINS`, and optionally `MIGRATION_DATABASE_URL` and `AI_API_KEY`). Use a placeholder for `CORS_ORIGINS` until the Vercel URL exists.
4. Deploy. The start script runs `alembic upgrade head` (idempotent) and then starts Uvicorn.
5. Verify:
   - `https://<api>.onrender.com/health` → `{"status":"ok"}`
   - `https://<api>.onrender.com/health/ready` → `{"status":"ok","database":"ok","migration":"0002_phase3a"}`

*Alternative:* the API is also packaged as a container (`backend/Dockerfile`, built from the repository root: `docker build -f backend/Dockerfile .`). It runs as a non-root user with a container health check, and can be deployed to any container host.

### 3.3 Web app (Vercel)
1. **Add New → Project**, import the repository, set **Root Directory** to `frontend`. The framework is detected as Next.js.
2. Add `BACKEND_URL` = your Render URL (no trailing slash). Deploy.
3. Copy the Vercel production URL into the API's `CORS_ORIGINS` on Render and redeploy the API.

### 3.4 Smoke test (do this before sharing the link)
- [ ] The overview loads with the "Demo workspace" banner and eight fictional initiatives.
- [ ] A second browser (or private window) gets its own workspace; changes in one don't appear in the other.
- [ ] Create an initiative with the wizard, evaluate it, and download the PDF and CSV.
- [ ] "Reset demo" restores the eight samples.
- [ ] `/api-docs` loads (if `ENABLE_API_DOCS=true`).
- [ ] With no `AI_API_KEY`, the Strategy assistant page says it is not configured, and nothing else is affected.
- [ ] Response headers include `Content-Security-Policy` (web) and `X-Content-Type-Options: nosniff` (API).

Only after this checklist passes should the README and case study state that a public demo exists.

## 4. Migrations

- They are applied automatically on every start (`scripts/start.sh`). They are safe to repeat: Alembic applies only missing revisions.
- Manually: `cd backend && DATABASE_URL=… alembic upgrade head`. Roll back one revision: `alembic downgrade -1`.
- Every revision runs a reviewed SQL file in `backend/migrations/sql/` and has a matching `_down.sql`. CI applies, rolls back and re-applies them on every push.
- `database/schema_current.sql` is generated from a migrated database for reference.

## 5. Least-privilege database roles (optional hardening)

The API never needs to change the schema. Splitting roles limits the damage if the app were ever compromised.

1. As an admin: run `database/roles_bootstrap.sql` (creates `aigraveyard_migrator` and `aigraveyard_app`, gives the schema to the migrator, creates `pgcrypto`). Set passwords from your secret store.
2. Run migrations as the migrator (`MIGRATION_DATABASE_URL`).
3. Run `database/roles_grants.sql`. The app role can then only read and write rows; reference tables and `alembic_version` are read-only.
4. Point `DATABASE_URL` at `aigraveyard_app`.

This was tested locally: the app works fully as `aigraveyard_app`, and `DROP TABLE`, `CREATE TABLE` and writes to reference data are denied. Managed providers differ in which roles may create roles or extensions; on Neon, create roles from the console or as the project owner, and check your provider's documentation if a statement is refused.

## 6. Health checks and monitoring

| Endpoint | Meaning | Use for |
|---|---|---|
| `GET /health` | The process is up | Render health check, uptime monitors |
| `GET /health/ready` | The database is reachable and the migration version is reported | Post-deploy verification |

Errors are logged server-side with a short reference id. The same id is shown to the user, so a report can be matched to the log line. Stack traces are never returned to clients.

## 7. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| First page load takes about a minute or shows "Cannot reach the AIgraveyard API" | Render free service waking from idle | Wait and press "Try again". This is expected on the free plan. A paid instance does not sleep. |
| API fails at start with `DATABASE_URL must be set in production` | Variable missing | Set it in Render. |
| API fails with `CORS_ORIGINS must list explicit origins` or `must use https` | `*`, empty or `http://` origin in production | Set the exact `https://` Vercel URL. |
| `/health/ready` returns 500 | Database unreachable, or the connection string lacks SSL | Use Neon's string including `sslmode=require`; check that the Neon project is not suspended. |
| Migration error `permission denied to create extension "pgcrypto"` | Migrating as a role that cannot create extensions | Run `roles_bootstrap.sql` as admin first, or migrate as the owner role. |
| Every demo visitor gets "Too many demo sessions from this network" | Client IP not read through the proxy, so all visitors share one IP | Set `TRUST_PROXY_HEADERS=true`, or raise `DEMO_SESSIONS_PER_IP_PER_HOUR`. |
| Frontend loads but every API call returns 404 or 502 | `BACKEND_URL` wrong or has a trailing slash | Fix it in Vercel and redeploy (rewrites are fixed at build time). |
| "The public demo has reached its capacity" | `MAX_ACTIVE_DEMO_WORKSPACES` reached | Lower `DEMO_TTL_DAYS`, run `python -m app.cli purge-expired`, or raise the cap if storage allows. |
| Neon storage approaching 1 GB | Many demo workspaces | Lower the caps or TTL; each sample workspace is small, but the caps bound the worst case. |
| Assistant returns 502 | Provider key, model or base URL wrong, or provider down | Check `AI_*` variables. The rest of the app is unaffected. |
| Fonts or styles missing | Stale build cache | Redeploy without cache. Fonts are self-hosted, so no third-party font host is needed. |
