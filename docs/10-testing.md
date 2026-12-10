# Testing

Three layers, each run against real components rather than mocks wherever possible.

| Suite | Location | What it exercises | Needs |
|---|---|---|---|
| Engine unit tests | `backend/tests/test_finance.py`, `test_scoring_risk_recommendation.py` | Formulas, edge cases, scoring, risk bands, guardrails | Python only |
| API contract tests | `backend/tests/test_api.py` | Stateless endpoints and validation | Python only |
| Integration tests | `backend/tests/test_integration.py` | HTTP → services → **PostgreSQL** (built with the real Alembic migrations) → engine | PostgreSQL |
| Launch-readiness tests | `backend/tests/test_launch_readiness.py` | PDF/CSV content against the API, rule-based review, assistant with a stub model, rate limits, caps, health, headers, error leakage, SQL injection, production config | PostgreSQL |
| End-to-end tests | `e2e/test_app.py` | **Real Chromium** → Next.js proxy → FastAPI → PostgreSQL, plus downloads, the assistant via `e2e/fake_llm.py`, axe-core audits, overflow checks | Running app + Playwright |
| CI | `.github/workflows/ci.yml` | All of the above plus migration round trip, constraint checks, Docker build, dependency audits | GitHub Actions |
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

## Results (December 10, 2026 run)

| Suite | Result |
|---|---|
| Backend: engine (61) + API (6) + integration (36) + launch readiness (29), on PostgreSQL 16 | **132 passed**, 0 failed |
| Same backend suite in a clean virtualenv from the pinned requirements | **132 passed** |
| End-to-end (Chromium, Next.js 16 production build), including axe-core audits of 10 pages in light and dark themes and overflow checks at 390/768/1024/1440px | **18 passed**, 0 failed |
| Frontend `tsc --noEmit` and `next build` | Pass |
| `pip-audit -r requirements.txt` / `npm audit` | No known vulnerabilities / 0 vulnerabilities |
| Migration up → down → up; constraint checks (5 expected failures) | Pass |
| Production entrypoint on an empty database (`APP_ENV=production`) | Pass: migrations applied, `/health/ready` OK, demo created |
| CI workflow | `actionlint` clean; steps reproduced locally. **Not yet run on GitHub.** |
| Docker image build | **Not verified**: the build environment cannot reach Docker Hub. The CI `docker` job builds it. |

### Accessibility audit

axe-core (WCAG 2.0/2.1 A and AA plus best practices) on every page in both themes. The first run found contrast below 4.5:1 for muted text in light mode, content outside landmarks, two unlabelled `<aside>` landmarks, an empty table header, invalid `<dl>` nesting, and two low-contrast labels in dark mode. All were fixed; the audit now reports **0 violations** and runs as an automated test. Manual checks: keyboard focus is visible, form fields have labels, statuses use icon or shape plus text, and reduced motion is respected.

### Mobile responsiveness

Automated: no horizontal overflow on any page at 390, 768, 1024 or 1440px. Manual review of screenshots at 390px: navigation collapses to a menu, tables scroll inside their panels, and the impact/feasibility matrix swaps inline labels for a key.

### Issues found and fixed in this phase
- A screen-reader-only label escaped its scroll container and made the evaluation page 660px wide on phones.
- Generating what-if scenarios marked the base evaluation "stale". Staleness now considers only the base case.
- The restricted database role could not run migration 0001 (`pgcrypto`). An admin bootstrap step was added.
- The assistant's number parser captured trailing commas ("$570,803,").
- The new rate limiter blocked the test suite's per-test demo sessions; the suite now raises limits explicitly, and dedicated tests check each limit.

### Issues found by CI on GitHub Actions (first runs)
- Two end-to-end tests timed out in setup waiting for Playwright's "networkidle", which a production Next.js build may never reach because it prefetches linked routes. The tests now wait for the page's loading markers to disappear.
- A real backend bug: with FastAPI's default dependency scope, the database commit ran after the response had been sent. On the faster CI runner, a test used a new workspace token before its workspace was committed and got 401. In the app this was masked by the frontend's retry, which silently created a second workspace, and a failed commit would have been reported as success. The session dependency now uses `scope="function"` so the commit completes first. Two regression tests were added; one of them fails if the old behaviour returns.

## Not yet covered

- The CI workflow has not yet run on GitHub; the results above are from local runs.
- No usability testing with real users yet.
- No load or performance testing.
- The assistant has been tested only with a stub model, never against a real provider. Real model output quality has not been evaluated.
- Screen-reader testing with real assistive technology (NVDA/VoiceOver) has not been done; axe covers automated rules only.
