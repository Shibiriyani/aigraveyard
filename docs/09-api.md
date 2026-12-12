# REST API Reference

Interactive OpenAPI documentation is served by FastAPI at `/docs` (proxied by the web app at `/api-docs`). This page summarises the endpoints and the conventions behind them.

## Conventions

| Topic | Rule |
|---|---|
| Authentication | Every workspace endpoint needs the header `X-Workspace-Token`. Get a token from `POST /api/demo/session`. Missing or expired token → `401`. |
| Isolation | Every query filters by the workspace resolved from the token. Another workspace's ids return `404`, never `403`, so their existence is not revealed. |
| Errors | All errors use `{"detail": [messages]}`. `401` token, `404` not found, `409` conflict or capacity limit, `413` body too large, `422` validation, `429` rate limit (with `Retry-After`), `500` unexpected (generic message with a reference id), `502`/`503` assistant provider or configuration. |
| Undefined numbers | `null` plus an explanation in `notes`, never `0`. |
| Calculations | Always done server-side by `backend/app/engine`. The frontend never calculates financial figures. |
| History | `POST …/evaluate` writes an immutable snapshot; nothing updates or deletes past runs except deleting the initiative. |

## Demo workspace

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/demo/session` | Create an isolated workspace seeded with the 8 fictional initiatives (already evaluated). Returns `token`. |
| GET | `/api/demo/session` | Validate the token; returns workspace info and the fictional-data notice. |
| POST | `/api/demo/reset` | Delete everything in this workspace and restore the samples and default settings. |

## Initiatives

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/initiatives` | List. Query: `q`, `department`, `recommendation` (incl. `Not evaluated`), `status`, `risk_level`, `archived`, `sort` (`name`, `department`, `investment`, `roi`, `npv`, `score`, `risk`, `recommendation`, `last_evaluated`, `updated`), `order`, `page`, `page_size` (≤100). |
| POST | `/api/initiatives` | Create. Only `name`, `business_problem` and `proposed_solution` are required, so drafts can be saved early. Optional `scores`, `financials`, `risks`. |
| GET | `/api/initiatives/{id}` | Full record, plus `completeness` (what is missing before evaluation) and `latest_evaluation` (with `stale`). |
| PATCH | `/api/initiatives/{id}` | Partial update. `scores` merge by key (null removes), `financials` replace the base case, `risks` replace the list. |
| DELETE | `/api/initiatives/{id}` | Permanent delete including history. |
| POST | `/api/initiatives/{id}/duplicate` | Copy inputs and scenarios as a new Draft (history is not copied). |
| POST | `/api/initiatives/{id}/archive` · `/unarchive` | Soft delete: hidden from the dashboard, history kept. |

## Evaluation and history

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/initiatives/{id}/evaluate` | Body `{scenario_id?}`. Runs the engine and saves a snapshot. `422` lists missing inputs. |
| GET | `/api/initiatives/{id}/evaluations` | History, newest first. |
| GET | `/api/evaluations/{run_id}` | One run: frozen inputs (`inputs_snapshot`) and the full engine output (`result`). |
| POST | `/api/initiatives/{id}/financials/preview` | Body `{scenario_id?, horizon_years?, discount_rate?}`. Live analysis, not saved (powers the 3-/5-year toggle). |

## Scenarios

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/initiatives/{id}/scenarios` | All scenarios with live NPV, ROI, IRR, payback and the recommendation each would produce. |
| POST | `/api/initiatives/{id}/scenarios` | Create a custom scenario with full assumptions. |
| POST | `/api/initiatives/{id}/scenarios/presets` | Create or refresh the Optimistic and Pessimistic presets from the base case. |
| PUT / DELETE | `/api/initiatives/{id}/scenarios/{scenario_id}` | Edit or delete (the base case cannot be deleted; edit it through the initiative). |

## Reports and exports

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/initiatives/{id}/report.pdf` | Executive PDF: summary, overview, rationale, financials and projections, scorecard, risks, scenarios, assumptions, limitations. `422` if not evaluated. |
| GET | `/api/initiatives/{id}/export.csv` | Long-format CSV (section, metric, year, value, unit) of the latest evaluation. |
| GET | `/api/portfolio/report.pdf` | Portfolio PDF: totals, ranked initiatives, departments, high risks, rationale per initiative. |
| GET | `/api/portfolio/export.csv` | One row per evaluated initiative. Undefined metrics are blank, never 0. |

All figures come from saved evaluation snapshots; scenarios are recomputed at export time and labelled. Limited to `REPORTS_PER_HOUR` per workspace.

## Assistant and assumption review

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/initiatives/{id}/review` | Rule-based assumption check (deterministic, no AI). Always available. |
| GET | `/api/assistant/status` | Whether the optional AI assistant is configured, and its tasks. No token needed. |
| POST | `/api/assistant` | `{task, initiative_id?, question?, business_context?}`. Returns labelled AI text plus `figure_check.verified` / `unverified`. `503` when not configured, `502` on provider failure. |

## Stateless engine (no token)

Used by the landing page. Nothing is stored.

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/financials` | Financial analysis of the given inputs (NPV, ROI, IRR, payback, cash flows). Powers "Test a bet of your own". |
| POST | `/api/evaluate` | Full evaluation (score, financials, risks, recommendation with reasons) of the given inputs. Powers the verdict lab. |
| GET | `/api/samples` | The fictional sample portfolio, evaluated, with each sample's inputs and cash flows so a client can re-run them with changes. |

## Health

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Liveness |
| GET | `/health/ready` | Database reachable; reports the migration version |

## Portfolio, settings, reference

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/portfolio/summary` | Dashboard aggregates from each active initiative's latest base-case run. Portfolio ROI from totals. |
| GET | `/api/portfolio/compare?ids=a,b` | 2–6 initiatives side by side, including per-criterion contributions. |
| GET | `/api/settings` | Criteria with weights, thresholds, guardrails, defaults. |
| PUT | `/api/settings/weights` | `{weights}`; must cover all 8 criteria, be ≥ 0 and total 100. 0 switches a criterion off. |
| PUT | `/api/settings/thresholds` | `{pursue, pilot, reassess, require_positive_npv_for_pursue, critical_risk_override}`. |
| POST | `/api/settings/reset` | Restore defaults. |
| GET | `/api/methodology` | Engine version, severity bands, risk categories with mitigation text, scenario presets. |
| GET | `/api/criteria`, `/api/risk-categories` | Reference lists. |
| POST | `/api/score`, `/api/financials`, `/api/evaluate` | Stateless calculators (no token needed); used for the wizard's live preview. |
