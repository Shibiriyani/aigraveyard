# System Architecture

## 1. Decision: keep the two-service stack, but make the engine the centre

The brief asks whether a simpler architecture would suit the MVP. Three options were considered:

| Option | What it is | Pros | Cons |
|---|---|---|---|
| **A. Next.js + FastAPI + PostgreSQL** (chosen) | TypeScript UI on Vercel; Python API; Supabase Postgres | Shows full-stack, API design, Python finance (the core skill); engine testable in isolation; matches the brief | Two deployments; CORS and env config to manage |
| B. Next.js only (TypeScript engine + Supabase) | One app, API routes in Next.js | One deploy, one language, fastest to ship | Loses the Python/Pandas data-analysis story; finance code mixed into web code |
| C. Streamlit / Dash | Python-only dashboard | Very fast to build | Looks like a generic data app (the brief says to avoid this); weak frontend and product signal |

**Why A:** the most valuable part of this project for an MIS/finance portfolio is the *calculation engine*. Python lets you show that work cleanly, test it rigorously and later use Pandas for portfolio analytics and CSV export. Next.js gives a polished enterprise UI. The cost of two deployments is small and is itself a realistic, interview-worthy skill.

**De-risking choices:**
- The engine (`backend/app/engine/`) is **pure Python with no web or database imports**. It can be tested, reused in scripts, or ported without touching anything else.
- Phase 3 starts with **stateless** endpoints (`POST /api/evaluate`), so the UI can be built before persistence exists.
- Local development uses Docker Compose Postgres; production uses Supabase. Same schema file for both.

## 2. Architecture diagram

```mermaid
flowchart LR
    U[User browser] -->|HTTPS| FE[Next.js + TypeScript<br/>Tailwind, Recharts<br/>Vercel]
    FE -->|REST / JSON| API[FastAPI<br/>Render / Railway / Fly]
    FE -.->|sign-in| AUTH[Supabase Auth]
    API -->|verify JWT| AUTH
    subgraph Backend
      API --> ENG[Calculation engine<br/>finance · scoring · risk · recommendation<br/>pure Python]
      API --> REPO[Data access<br/>SQLAlchemy]
      API -.optional.-> LLM[LLM provider<br/>server-side key only]
      API --> RPT[Report builder<br/>PDF / CSV]
    end
    REPO --> DB[(PostgreSQL<br/>Supabase)]
```

Request flow for "evaluate an initiative":
1. UI sends the initiative id → API loads scores, weights, assumptions, risks and thresholds from Postgres.
2. API calls `scoring.score()`, `finance.analyze()`, `risk.assess()`, `recommendation.recommend()`.
3. API writes an immutable `evaluation_runs` snapshot (+ projections + recommendation) and returns the result.
4. UI renders numbers, charts and the "why" panel straight from the response. **The frontend never calculates financial figures**, so there is one source of truth.

## 3. Key technical decisions (for interviews)

| Decision | Choice | Rationale |
|---|---|---|
| Where calculations live | Backend engine only | One source of truth; testable; UI can't drift from the formulas |
| Undefined metrics | `null` + reason string | Showing ROI = ∞ or IRR = 0% would mislead decision-makers |
| IRR algorithm | Bisection, only for conventional cash flows | Guaranteed to converge; avoids reporting one of several valid IRRs |
| Score normalisation | `(score − 1) / 9` | Uses the full 0–100 range; worst = 0, best = 100 |
| Stored vs derived data | Store inputs; snapshot outputs per run | Avoids stale derived values while keeping an audit trail |
| Validation | UI → Pydantic (422) → engine → DB CHECK | Defence in depth; each layer protects the next |
| AI usage | Optional, server-side, labelled, no numbers | Core value works offline; avoids "AI invented the ROI" |
| Auth | Demo: workspace tokens (Phase 3D). Later: Supabase Auth (JWT verified in FastAPI) for real accounts | No passwords to handle; real accounts are a later phase |
| Multi-tenancy | `organization_id` on every business table | Simple, enforceable with row-level security later |

## 4. Repository structure

```
aigraveyard/
├── README.md
├── docs/                         PRD, research plan, architecture, DB, formulas, scoring,
│   │                             wireframes, roadmap, API reference, testing report
│   └── screenshots/
├── database/
│   ├── schema.sql                v0.1 design (historical; equals migration 0001)
│   ├── schema_current.sql        generated from the migrated database
│   ├── seed/sample_initiatives.json   fictional demo portfolio
│   └── tests/constraint_checks.sql
├── backend/
│   ├── alembic.ini
│   ├── migrations/               Alembic; each revision runs a reviewed .sql file
│   │   ├── sql/0001_initial.sql, 0002_phase3a.sql (+ _down.sql)
│   │   └── versions/
│   ├── app/
│   │   ├── engine/               pure calculation logic (no I/O), versioned
│   │   ├── db/                   session (connection pool, per-request transaction) + ORM models
│   │   ├── services/             initiatives, evaluation, scenarios, portfolio, settings, workspaces
│   │   ├── schemas/              Pydantic request models (validation)
│   │   ├── api/                  routers: demo, workspace resources, stateless calculators
│   │   ├── errors.py             error types -> {"detail": [...]} responses
│   │   ├── cli.py                create-workspace, purge-expired
│   │   └── main.py
│   └── tests/                    engine, API, PostgreSQL integration
├── frontend/                     Next.js 16 (App Router), TypeScript, Tailwind 4, Recharts
│   ├── next.config.ts            proxies /api/* to FastAPI (no API URL or secret in the browser)
│   └── src/
│       ├── app/                  overview, initiatives (list, new, [id], [id]/edit), financials,
│       │                         compare, settings, methodology
│       ├── components/           AppShell, ui (design system), charts, wizard, score breakdown, risk matrix
│       └── lib/                  api client + workspace token, types, formatting, glossary
└── e2e/test_app.py               Playwright end-to-end tests
```

### Added in the launch-readiness phase
`backend/app/config.py` (environment settings and production guards), `security.py` (rate limits, headers, error handler), `services/reports.py` (PDF/CSV), `services/assistant.py` + `review.py` (optional AI and rule-based checks), `backend/Dockerfile`, `backend/scripts/start.sh`, `render.yaml`, `.github/workflows/ci.yml`, `database/roles_*.sql`, `e2e/fake_llm.py`, `case-study/`.

## 4a. Phase 3 decisions

| Decision | Choice | Rationale |
|---|---|---|
| Migrations | Alembic revisions that run plain, reviewed SQL files | Keeps CHECKs, partial indexes and the trigger readable; ORM models describe columns, SQL owns constraints |
| ORM | SQLAlchemy 2.x typed models + a thin service layer | Routes stay small; services are testable; the engine stays free of I/O |
| Transactions | One session per request; commit on success, rollback on any error | A failed request never leaves half-written data |
| Demo isolation | Each visitor gets a private workspace (organization) with a random 256-bit token; only its SHA-256 hash is stored | No accounts needed; one visitor cannot see another's data; expired workspaces are purged (7-day sliding expiry) |
| History | Append-only `evaluation_runs` with frozen inputs, weights and full output; `engine_version` recorded | Edits and settings changes mark results stale instead of rewriting them |
| Base vs scenario runs | Dashboard uses the latest base-case run; scenario runs are kept in history only | A what-if never silently changes the portfolio view |
| Browser to API | Next.js rewrites `/api/*` to FastAPI | Same origin: no CORS, no backend URL in client code |
| Charts | Recharts; one y-axis per chart; verdicts use a validated one-hue ordinal ramp plus distinct shapes | Readable for colour-blind users; identity never depends on colour alone |

## 5. Hosting plan

| Component | Host | Notes |
|---|---|---|
| Frontend | Vercel | `NEXT_PUBLIC_API_URL` only; no secrets |
| API | Render, Railway or Fly.io | Compare current free-tier limits at deploy time; free tiers may sleep when idle |
| Database + Auth | Supabase | Run `schema.sql` via SQL editor or migrations |
| Secrets | Host env vars | `DATABASE_URL`, `SUPABASE_JWT_SECRET`, optional `LLM_API_KEY` |
