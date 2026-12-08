# Testing

Three layers, each run against real components rather than mocks wherever possible.

| Suite | Location | What it exercises | Needs |
|---|---|---|---|
| Engine unit tests | `backend/tests/test_finance.py`, `test_scoring_risk_recommendation.py` | Formulas, edge cases, scoring, risk bands, guardrails | Python only |
| API contract tests | `backend/tests/test_api.py` | Stateless endpoints and validation | Python only |
| Integration tests | `backend/tests/test_integration.py` | HTTP → services → **PostgreSQL** (built with the real Alembic migrations) → engine | PostgreSQL |
| End-to-end tests | `e2e/test_app.py` | **Real Chromium** → Next.js proxy → FastAPI → PostgreSQL | Running app + Playwright |
| DB constraint checks | `database/tests/constraint_checks.sql` | CHECKs, partial unique indexes, weights trigger | PostgreSQL |

## How to run

```bash
# backend (engine + API + integration). Integration tests are skipped if no database is reachable.
cd backend
TEST_DATABASE_URL=postgresql+psycopg://user:pass@localhost:5432/aigraveyard_test pytest

# end-to-end (start the API and web app first, see README)
pip install pytest playwright && playwright install chromium
APP_URL=http://localhost:3000 pytest e2e
```

`TEST_DATABASE_URL` must point at a disposable database: the suite drops and recreates it.

## Coverage of the Phase 3E checklist

| Requirement | Where it is verified |
|---|---|
| Initiative creation and editing | `test_create_read_update_persists_to_database`, `test_draft_can_be_saved_incomplete_but_not_evaluated`, E2E `test_wizard_validation_create_persist_evaluate` |
| Persistent storage | Integration test re-reads rows through an independent DB connection; E2E reloads the page and resumes at the same wizard step |
| Input validation | 10 parametrised invalid-payload cases (422), duplicate name (409), malformed ids (404), invalid sort (422); E2E client-side messages |
| Financial calculation consistency | `test_saved_evaluation_matches_engine_exactly`, `test_every_sample_matches_engine`; E2E checks the NPV shown in the UI against the API |
| Scoring consistency | Same tests compare stored scores with direct `scoring.score()` calls |
| Undefined metrics | `test_undefined_metrics_stay_null_not_zero`; E2E `test_undefined_metrics_are_not_zero` |
| Revenue margin rule | `test_revenue_without_margin_marks_evaluation_incomplete` (incomplete + capped, then complete once the margin is added) |
| Risk overrides | `test_critical_risk_override_and_its_removal`; E2E checks the override text on the evaluation page |
| Dashboard aggregation | `test_dashboard_aggregates_match_engine_totals` (including that portfolio ROI ≠ the average of ROIs); E2E compares KPI tiles with the API |
| Opportunity comparison | `test_compare`; E2E selects rows in the inventory and opens the comparison |
| Evaluation history | `test_history_is_preserved_when_weights_change`, `…_when_assumptions_change`; E2E stale notice → re-evaluate → history row |
| Demo isolation and reset | `test_visitors_cannot_see_or_modify_each_others_data`, `test_reset_restores_samples_and_default_settings`; E2E with two browser contexts |
| Error handling | 401/404/409/422 tests; E2E forces a 500 and checks the error state and "Try again" |
| Responsive layouts | E2E asserts no horizontal overflow on 8 pages at 390, 768, 1024 and 1440 px |

## Results (December 8, 2026 run)

| Suite | Result |
|---|---|
| Backend: engine + API + integration (PostgreSQL 16) | **103 passed**, 0 failed |
| End-to-end (Chromium, Next.js 16 production build) | **13 passed**, 0 failed (run twice, both green) |
| Frontend TypeScript (`tsc --noEmit`) and `next build` | Pass |

Problems the tests caught and that were fixed before this run:
- The form labels included the info icon, so screen readers announced inputs as "Monthly operating cost About…". The icon now sits outside the `<label>`.
- Reloading the wizard jumped back to an earlier step. The current step is now kept in the URL.
- New evaluations were flagged "stale" immediately, because PostgreSQL's `now()` returns the transaction start while edits used the app clock. All timestamps now come from one clock.
- Panels in CSS grids overflowed on phones (grid items default to `min-width: auto`).

## Not yet covered

- No CI pipeline yet (planned for Phase 6). The results above are from a local run.
- No usability testing with real users yet.
- No load or performance testing.
- No automated accessibility audit (e.g. axe); accessibility has been checked manually (labels, focus rings, roles, colour plus shape or icon for every status).
