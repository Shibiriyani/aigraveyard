# AIgraveyard

**AI Investment & Opportunity Intelligence.** Decide which AI initiatives deserve funding *before* they become another abandoned pilot.

AIgraveyard is a decision-support web application for evaluating proposed AI initiatives. It combines a **weighted scorecard**, a **financial model** (ROI, NPV, IRR, payback, break-even) and an **AI-specific risk assessment** into an **explainable** recommendation: *Pursue*, *Pilot first*, *Reassess* or *Do not pursue*. Every number is calculated by a tested Python engine, and every recommendation lists the reasons and overrides behind it. The core needs no AI API.

![Portfolio overview](docs/screenshots/overview-light.png)

## What it does

- **Overview dashboard**: investment, annual benefits, portfolio ROI (computed from totals, not averaged), average score, high-risk initiatives, recommendation mix, top ranked, investment by department, benefits versus costs, and an impact-versus-feasibility matrix. All figures come from the backend.
- **Opportunity inventory**: search, filter, sort and page through initiatives; evaluate, edit, duplicate, archive, delete; select 2–6 to compare.
- **Six-step wizard**: problem → feasibility → financials (with a live backend preview) → impact → risks → review. Drafts save at every step, and a reload resumes the same step.
- **Evaluation page**: the verdict, the base band before guardrails, the reasons in order, overrides, financial performance, weighted breakdown, strengths and weaknesses, risk matrix, key assumptions, scenarios and full history.
- **Financial intelligence**: 3- or 5-year horizon, adjustable discount rate, cash-flow chart, year-by-year table, break-even and the formulas filled in with the actual numbers.
- **Comparison workspace**, **framework settings** (weights that must total 100%, thresholds, guardrails, reset) and a **methodology** page written for business readers.
- **Public demo**: every visitor gets a private workspace with eight **fictional** initiatives, no account needed, and a reset button.

| | |
|---|---|
| ![Evaluation](docs/screenshots/evaluation.png) | ![Financials, dark mode](docs/screenshots/financials-dark.png) |

## Run locally

Requirements: Python 3.11+, Node 20+, PostgreSQL 15+.

```bash
# 1. Database
createdb aigraveyard

# 2. API (http://localhost:8000, docs at /docs)
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
export DATABASE_URL=postgresql+psycopg://USER:PASS@localhost:5432/aigraveyard
alembic upgrade head
uvicorn app.main:app --reload

# 3. Web app (http://localhost:3000)
cd ../frontend
npm install
BACKEND_URL=http://127.0.0.1:8000 npm run dev
```

Open http://localhost:3000. A demo workspace with the sample portfolio is created automatically.

## Tests

```bash
cd backend && TEST_DATABASE_URL=postgresql+psycopg://USER:PASS@localhost:5432/aigraveyard_test pytest
APP_URL=http://localhost:3000 pytest e2e          # with both servers running; needs Playwright
```

Latest local run (December 8, 2026): **103 backend tests passed** (engine, API and PostgreSQL integration) and **13 end-to-end browser tests passed**. See the [testing report](docs/10-testing.md) for coverage and known gaps.

## Documentation

| Doc | Contents |
|---|---|
| [Product requirements](docs/01-product-requirements.md) | Problem, personas, scope, acceptance criteria |
| [Competitor research plan](docs/02-competitor-research-plan.md) | Research questions, method, feature matrix |
| [Architecture](docs/03-architecture.md) | Stack decision, diagram, structure, Phase 3 decisions |
| [Database design](docs/04-database-design.md) | ER diagram, normalisation, data dictionary, migrations |
| [Financial formulas](docs/05-financial-formulas.md) | Every formula, worked example, edge cases |
| [Scoring & recommendations](docs/06-scoring-and-recommendations.md) | Scorecard, risk matrix, guardrails |
| [Wireframes](docs/07-wireframes.md) | Original low-fidelity screens |
| [Roadmap](docs/08-roadmap.md) | Phases and status |
| [API reference](docs/09-api.md) | Endpoints and conventions |
| [Testing](docs/10-testing.md) | Suites, coverage, results, gaps |

## Tech stack

Next.js 16 · TypeScript · Tailwind CSS 4 · Recharts · FastAPI · Pydantic · SQLAlchemy 2.1 · Alembic · PostgreSQL · pytest · Playwright

## Responsible use and limitations

- **All sample data is fictional.** Northbridge Meridian Group and its initiatives are invented for demonstration and are labelled as such throughout the app.
- Scorecard ratings are human judgements; the tool makes them consistent and transparent, not objective.
- The financial model is annual and pre-tax: no depreciation, inflation or terminal value, and a single currency.
- Default weights and thresholds are this project's choices, not an industry standard.
- Not yet built: real user accounts, an AI assistant, PDF/CSV export, CI and public deployment (see the [roadmap](docs/08-roadmap.md)).

## Author

Built by Shivani Puram · [shivanipuram.me](https://shivanipuram.me)
