# Product Requirements Document — AIgraveyard

**Product:** AIgraveyard — AI Investment & Opportunity Intelligence Platform
**Version:** 0.1 (MVP definition)
**Status:** Draft for build

> The name is the thesis: many AI projects end up in a "graveyard" of pilots that never paid off. This tool helps decide which ones deserve to live *before* money is spent.

---

## 1. Problem

Organizations approve AI initiatives without a consistent way to weigh business value against cost, feasibility, readiness and risk. Decisions are made from enthusiasm, vendor demos or one-off spreadsheets that are hard to compare and impossible to audit later.

## 2. Objective

A decision-support web application where a team can **submit, score, financially model, risk-assess, compare and prioritize** AI initiatives, and get a recommendation that is:

- **Deterministic:** the same inputs always give the same answer.
- **Explainable:** every number traces back to a visible formula and input.
- **Auditable:** each evaluation is saved as an immutable snapshot.
- **AI-optional:** the core works with no paid AI API. AI only *assists* and is always labelled.

## 3. Target users and primary jobs

| Persona | Primary job-to-be-done | What they need from the product |
|---|---|---|
| Executive sponsor | "Which AI bets should we fund this quarter?" | Ranked portfolio, one-page summary, clear recommendation |
| Financial analyst | "Does the business case hold up?" | ROI, NPV, IRR, payback, scenarios, visible assumptions |
| Product manager / innovation team | "Capture and compare ideas consistently." | Structured intake form, scorecard, status tracking |
| Technology consultant | "Run a repeatable assessment for a client." | Configurable weights and thresholds, exportable report |
| Small business owner | "Is this AI tool worth it for me?" | Simple inputs, plain-language explanation |

## 4. Scope

### 4.1 MVP (Phase 3) — must have

| ID | Requirement | Acceptance criteria |
|---|---|---|
| M1 | Initiative inventory: create, edit, delete, search, view | All 18 brief fields stored; required fields validated; search by name/department/status |
| M2 | Weighted scorecard | 8 criteria rated 1–10; custom weights rejected unless they total 100; score 0–100 with per-criterion breakdown |
| M3 | Financial analysis | ROI, NPV, IRR (when defined), payback, discounted payback, break-even, 3-/5-year projection; configurable discount rate and horizon; undefined metrics shown as "n/a" with a reason |
| M4 | Recommendation | Pursue / Pilot first / Reassess / Do not pursue from configurable thresholds, with written reasons |
| M5 | Executive dashboard | Every tile calculated from stored data (no hard-coded numbers): count, total cost, total annual benefit, portfolio ROI, average risk, status counts, top ranked, spend by department, value-vs-feasibility chart |
| M6 | Sample data | 8 clearly labelled fictional initiatives spanning favourable, unfavourable and uncertain outcomes |
| M7 | Input validation | Invalid ranges rejected in the UI, API (422) and database (CHECK constraints) |

### 4.2 Phase 4 — should have
Risk register with 5×5 matrix and mitigation suggestions; critical-risk override; optimistic/base/pessimistic scenarios with side-by-side comparison.

### 4.3 Phase 5 — could have
Optional AI consultant (server-side key, labelled output, never produces financial figures); PDF and CSV report export.

### 4.4 Out of scope (v1)
Multi-currency, real-time collaboration, integrations with ERP/PPM tools, approval workflows, mobile app.

## 5. Functional rules (summary)

Full detail lives in the methodology docs:

- Scoring — [06-scoring-and-recommendations.md](06-scoring-and-recommendations.md)
- Financial formulas — [05-financial-formulas.md](05-financial-formulas.md)
- Data model — [04-database-design.md](04-database-design.md)

Key rules:
1. Criteria where a high rating is bad (complexity, risk exposure) are flipped so a higher normalized score is always better.
2. A project with negative NPV cannot be "Pursue" (configurable).
3. An unresolved *critical* risk (probability × impact ≥ 15) caps the recommendation at "Reassess" (configurable).
4. Metrics that are mathematically undefined are never shown as 0 or ∞.

## 6. Non-functional requirements

| Area | Requirement |
|---|---|
| Explainability | Each result screen shows its formula and inputs |
| Security | No API keys in the frontend; all secrets server-side env vars; row-level access by organization |
| Privacy | Collect only email and display name for users; no personal data required in initiatives |
| Accessibility | WCAG 2.1 AA colour contrast; keyboard navigable; charts have table alternatives |
| Performance | Evaluation of one initiative < 200 ms server-side (pure Python, no external calls) |
| Testability | Engine is pure functions with unit tests; API has integration tests |
| Honesty | Sample data labelled fictional everywhere it appears; AI text labelled; no invented results in README/case study |

## 7. Success criteria for the portfolio project

These are build goals, not claimed outcomes:

- A reviewer can open the deployed app, load sample data, and understand why each initiative got its recommendation within a few minutes.
- Every financial figure on screen can be reproduced by hand from the documented formulas.
- The test suite runs green in CI on every push.
- The project can be explained end-to-end in a 10-minute interview walkthrough.

## 8. Assumptions and limitations

- Ratings on the scorecard are human judgements; the tool makes them consistent and transparent, not objective.
- Benefit estimates are user-supplied; garbage in, garbage out. Scenarios and break-even analysis exist to show how sensitive the answer is.
- Cash flows are modelled annually with end-of-year discounting; taxes, depreciation and inflation are not modelled in v1.
- Revenue impact is converted to profit with a user-entered margin (default 100%, flagged as an assumption).
