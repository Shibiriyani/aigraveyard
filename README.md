# AIgraveyard

[![CI](https://github.com/Shibiriyani/aigraveyard/actions/workflows/ci.yml/badge.svg)](https://github.com/Shibiriyani/aigraveyard/actions/workflows/ci.yml)

**AI Investment & Opportunity Intelligence.** Decide which AI initiatives deserve funding *before* they become another abandoned pilot.

AIgraveyard is a decision-support web application for evaluating proposed AI initiatives. It combines a **weighted scorecard**, a **financial model** (ROI, NPV, IRR, payback, break-even) and an **AI-specific risk assessment** into an **explainable** recommendation: *Pursue*, *Pilot first*, *Reassess* or *Do not pursue*. Every figure comes from a tested, deterministic Python engine with published formulas. An optional AI assistant can explain results, but it never produces them, and every number it quotes is checked.

> **Fictional data:** the demo organisation (Northbridge Meridian Group) and all its initiatives are invented for demonstration.
> **Live demo:** [aigraveyard.shivanipuram.me](https://aigraveyard.shivanipuram.me). Fictional sample data, a private workspace per visitor, no sign-up. Hosted on Vercel (web), Render (API) and Neon (PostgreSQL), all on free plans, so the first visit after a quiet spell can take about a minute while the API wakes up. Smoke-tested December 10, 2026 ([checklist](docs/deployment.md#34-smoke-test-do-this-before-sharing-the-link)).

![Portfolio overview](docs/screenshots/overview-dark.png)

## Features

- **Landing page** with a 3D graveyard of the sample portfolio (WebGL), a "survival curve" of the sample portfolio and a link into the demo.
- **Overview dashboard:** investment, benefits, portfolio ROI (from totals, not averaged), recommendation mix, impact-versus-feasibility matrix, department spend, benefits versus costs. Portfolio PDF and CSV export.
- **Opportunity inventory:** search, filter, sort and paginate; evaluate, edit, duplicate, archive, delete; compare 2–6 initiatives.
- **Six-step wizard** with drafts saved at each step and a live financial preview from the backend.
- **Evaluation page:** the verdict and why, guardrail overrides, financials, weighted breakdown, strengths and weaknesses, 5×5 risk matrix, rule-based assumption check, scenarios, full history, PDF and CSV report.
- **Financial intelligence:** 3- or 5-year horizon, adjustable discount rate, cash-flow chart, year-by-year table, break-even, formulas filled in with the actual numbers.
- **Strategy assistant (optional):** grounded in saved results, labelled as AI, unverified figures flagged; off without an API key.
- **Framework settings** (weights must total 100%, thresholds, guardrails), **methodology** page, light and dark mode, responsive down to 390px.
- **Public demo:** a private workspace per visitor, no account needed, with a reset button.

| | |
|---|---|
| ![Evaluation](docs/screenshots/evaluation.png) | ![Assistant guardrail, stub model](docs/screenshots/assistant.png) |

## Run locally

Requirements: Python 3.12+, Node 20.9+, PostgreSQL 15+.

```bash
# 1. Database
createdb aigraveyard

# 2. API  (http://localhost:8000, docs at /docs)
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
export DATABASE_URL=postgresql+psycopg://USER:PASS@localhost:5432/aigraveyard
alembic upgrade head
uvicorn app.main:app --reload

# 3. Web app  (http://localhost:3000)
cd ../frontend
npm ci
BACKEND_URL=http://127.0.0.1:8000 npm run dev
```

Optional AI assistant: set `AI_API_KEY` (and `AI_PROVIDER`, `AI_MODEL`) for the API. Without them the assistant page explains that it is off, and everything else works.

## Tests

```bash
cd backend && TEST_DATABASE_URL=postgresql+psycopg://USER:PASS@localhost:5432/aigraveyard_test pytest
python -m playwright install chromium && APP_URL=http://localhost:3000 pytest e2e   # both servers running
```

Latest local run (December 10, 2026): **132 backend tests passed** (engine, API, PostgreSQL integration, reports, assistant, security) and **18 end-to-end browser tests passed** (including axe accessibility audits in both themes and overflow checks at four screen widths). `pip-audit` and `npm audit` report no known vulnerabilities. CI runs all of this on every push ([workflow](.github/workflows/ci.yml)); the first fully green run on GitHub Actions was [CI #4](https://github.com/Shibiriyani/aigraveyard/actions/workflows/ci.yml) on December 10, 2026 (backend, frontend, container build and end-to-end jobs). The badge at the top shows the latest run. Details and known gaps: [testing report](docs/10-testing.md).

## Documentation

| Doc | Contents |
|---|---|
| [Case study](docs/case-study.md) ([HTML page](case-study/), published to GitHub Pages by `.github/workflows/pages.yml`) | The project story for shivanipuram.me |
| [Product requirements](docs/01-product-requirements.md) | Problem, personas, scope, acceptance criteria |
| [Competitor research](docs/competitor-research.md) | Sourced comparison matrix across six categories |
| [Architecture](docs/03-architecture.md) | Stack decision, diagram, structure, key decisions |
| [Database design](docs/04-database-design.md) | ER diagram, normalisation, data dictionary, migrations |
| [Financial formulas](docs/05-financial-formulas.md) | Every formula, worked example, edge cases |
| [Scoring & recommendations](docs/06-scoring-and-recommendations.md) | Scorecard, risk matrix, guardrails |
| [API reference](docs/09-api.md) | Endpoints, errors, conventions |
| [Testing](docs/10-testing.md) | Suites, results, accessibility audit, gaps |
| [Security review](docs/security-review.md) | Isolation, validation, limits, secrets, dependencies, open items |
| [Responsible AI](docs/responsible-ai.md) | How AI is used and constrained |
| [Deployment](docs/deployment.md) | Vercel + Render + Neon, environment variables, troubleshooting |
| [Interview preparation](docs/interview-prep.md) | 36 questions with answers |
| [Roadmap](docs/08-roadmap.md) | Status by phase |

## Tech stack

Next.js 16 · TypeScript · Tailwind CSS 4 · three.js (React Three Fiber) · Recharts · FastAPI · Pydantic · SQLAlchemy 2.1 · Alembic · PostgreSQL · ReportLab · pytest · Playwright · axe-core · GitHub Actions

## Limitations

- Annual, pre-tax financial model; no depreciation, inflation or terminal value; benefits flat once live.
- Scorecard ratings are human judgements made consistent, not objective. Default weights are this project's choices.
- No user accounts yet (anonymous demo workspaces only). Rate limits are in memory, for a single instance.
- The assistant has been tested only with a stub model. Real-model answers are unevaluated and may be wrong; numbers in them are checked, reasoning is not.

## Author

Built by Shivani Puram · [shivanipuram.me](https://shivanipuram.me)
