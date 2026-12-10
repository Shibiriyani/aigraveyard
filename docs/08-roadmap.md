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

## Phase 5: AI assistant and reporting ✅
- ✅ Executive PDF reports (initiative and portfolio) and CSV exports from saved snapshots, verified against the API in tests
- ✅ Optional AI strategy assistant: provider-agnostic, grounded in saved results, numbers verified, labelled, disabled without a key
- ✅ Rule-based assumption check (no AI)

## Phase 6: Quality and launch
- ✅ Security review and hardening: rate limits, demo caps, resource caps, CSP and headers, least-privilege roles, error handling
- ✅ Pinned, audited dependencies
- ✅ GitHub Actions CI workflow (passing on GitHub since run #4, December 10, 2026)
- ✅ Automated accessibility audit (axe) and responsive checks
- ✅ Deployment guide, Render blueprint, Dockerfile (image build not verified locally)
- ✅ Evidence-based competitor research, case study, interview preparation
- ✅ Deployed and smoke-tested at https://aigraveyard.shivanipuram.me (Vercel + Render + Neon), December 10, 2026
- ⬜ Usability testing with 3 to 5 people
- ⬜ Nonce-based CSP; shared rate-limit store; real accounts
- ⬜ Custom scenario editor UI; benefits tracking after go-live
