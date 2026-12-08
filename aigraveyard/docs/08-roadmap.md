# MVP Feature List & Implementation Roadmap

Status key: ✅ done · 🔜 next · ⬜ planned

## Phase 1: Product definition
- ✅ Product requirements document
- ✅ Competitor research plan (execution: ⬜ desk research, ⬜ interviews, ⬜ feature matrix)

## Phase 2: Design
- ✅ Architecture, data model, ER diagram, formulas, scoring method, wireframes

## Phase 3: Functional MVP
**3 (step 1): Calculation engine + stateless API** ✅

**3A: Backend and database integration** ✅
- ✅ Connection management (pooled engine, per-request transaction), SQLAlchemy models, Alembic migrations (up/down tested)
- ✅ Initiative CRUD, duplicate, archive, search, filter, sort, pagination
- ✅ Persistent scores, financial assumptions, scenarios, risks, settings
- ✅ Immutable evaluation history with staleness detection
- ✅ Sample data seeding per workspace
- ✅ Revenue-margin rule: missing margin → incomplete evaluation, capped at Reassess
- ✅ Integration tests against PostgreSQL

**3B/3C: Next.js frontend and visual design** ✅
- ✅ Overview dashboard, inventory, 6-step wizard with draft saving, evaluation page, financial intelligence (3-/5-year), comparison workspace, framework settings, methodology
- ✅ Light and dark mode, responsive down to 390 px, loading, empty and error states, glossary tooltips

**3D: Demo experience** ✅
- ✅ Isolated workspace per visitor without an account; reset; fictional-data notices throughout

**3E: Testing** ✅
- ✅ 103 backend tests and 13 end-to-end browser tests passing (see [testing report](10-testing.md))

## Phase 4: Risk and scenarios
- ✅ Risk register with 5×5 matrix, suggested mitigations and override (built during Phase 3)
- ✅ Optimistic and pessimistic presets with live comparison (built during Phase 3)
- 🔜 Scenario editor UI for custom scenarios (API exists; UI currently creates presets only)
- ⬜ Side-by-side scenario chart

## Phase 5: AI assistant and reporting
- ⬜ Provider-agnostic LLM interface; key only in server env; feature hidden when no key
- ⬜ The assistant may summarise, list missing assumptions and suggest mitigations. It may **not** output financial figures, and every response is labelled "AI-generated, verify before use".
- ⬜ CSV export (Pandas) and PDF executive report

## Phase 6: Quality and launch
- ⬜ GitHub Actions CI (pytest with a Postgres service, tsc, next build, Playwright)
- ⬜ Automated accessibility audit (axe) and usability testing with 3–5 people
- ⬜ Deploy: Vercel (web) + Render/Railway/Fly (API) + Supabase (Postgres); scheduled `purge-expired`
- ⬜ Rate limiting on demo-session creation
- ⬜ Portfolio case study
