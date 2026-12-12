# AIgraveyard: deciding which AI investments deserve to live

A case study by Shivani Puram, Business and Management Information Systems. An independent portfolio project spanning product, finance, data and software. Status: deployed and tested.

**Try it:** [aigraveyard.shivanipuram.me](https://aigraveyard.shivanipuram.me) (no sign-up; each visitor gets a private workspace of fictional data).

Source code and documentation: [github.com/Shibiriyani/aigraveyard](https://github.com/Shibiriyani/aigraveyard)

> All organisations, initiatives and figures shown are **fictional sample data** created for this project. No real company, customer, user, saving or result is described.

![Landing page](screenshots/landing.png)

![Portfolio overview](screenshots/overview-dark.png)

## The problem

Organisations are under pressure to "do something with AI", and the proposals pile up: a support chatbot, invoice automation, demand forecasting. Each comes with optimistic estimates and a vendor demo. What is usually missing is a consistent way to compare them before money is committed: one that weighs business value against cost, feasibility, readiness and AI-specific risks such as hallucination, privacy and vendor lock-in.

Without that, decisions get made in one-off spreadsheets that can't be compared or audited later, and many pilots never pay off. The name is the thesis: AIgraveyard helps decide which ideas deserve to live *before* they become another abandoned pilot.

## Who it is for

| User | What they need | How the product answers it |
|---|---|---|
| Executive sponsor | A verdict and the reasons | The evaluation page leads with the recommendation and a numbered "why" |
| Financial analyst | Defensible numbers | NPV, IRR, payback and break-even, with every formula shown using the actual values |
| Consultant | A repeatable method to adapt | Configurable weights, thresholds and guardrails; PDF and CSV exports |
| Innovation team | Consistent intake | A six-step wizard that saves drafts and explains every term |

## Market research

I reviewed public sources for twelve products and frameworks across six categories: AI governance, technology investment management, AI readiness assessment, enterprise portfolio management, AI use-case prioritisation, and financial decision support. Sources and access dates are in the [competitor research](competitor-research.md).

What the evidence suggests, stated cautiously:
- Governance platforms (such as Credo AI and IBM watsonx.governance) put risk and compliance first. Portfolio and planning tools (such as ServiceNow SPM, Planview and Anaplan) focus on investment and capacity, and their pages reviewed did not describe AI-specific risk categories.
- Free readiness tools (Cisco, Microsoft) assess the organisation, not a specific business case. Analyst prioritisation tools exist but are paywalled.
- A free, transparent tool that combines a scorecard, discounted cash flow and an AI risk register for one initiative is a plausible niche. **I do not claim it is the first or only one.** Credo AI, for example, describes prioritising AI use cases by risk-to-revenue potential.

## Product objectives

1. **Deterministic:** the same inputs always give the same recommendation.
2. **Explainable:** every number traces to a visible formula and input.
3. **Auditable:** each evaluation is saved as an immutable snapshot.
4. **AI-optional:** the whole product works without a paid AI API.

## Requirements, delivered

| Area | What was built |
|---|---|
| Inventory | Create, edit, duplicate, archive and delete initiatives; search, filter, sort and paginate |
| Scorecard | Eight weighted criteria (weights must total 100%); lower-is-better criteria flipped; per-criterion explanation |
| Financials | ROI, NPV, IRR (only when unique), payback, discounted payback, break-even, 3- and 5-year views |
| Risk | Ten AI-specific categories, 5×5 matrix, rule-based mitigations, critical-risk override |
| Scenarios | Base, optimistic and pessimistic cases with live comparison |
| Reports | Executive PDF per initiative and for the portfolio; CSV exports; figures read from saved snapshots |
| Assistant | Optional, grounded in saved results, every quoted number checked |
| Demo | Private workspace per visitor without an account, reset button, fictional-data labels everywhere |

## Design decisions

- **The verdict is the centrepiece.** The evaluation page leads with the recommendation, the band the score alone would give, and a numbered list of reasons, including any guardrail that lowered it.
- **A visual identity from the subject.** The "survival curve" look: deep navy by default (with a light mode), electric indigo for what pays back, coral where value never returns, and an arch monogram logo, an "A" shaped like a headstone with an "I" as its doorway. On the landing page and in the inventory, each initiative gets a life line: neutral while it repays, indigo once it has paid back, coral if it never does, always with the payback in words too. Undefined numbers read "n/a", never 0.
- **A 3D hero built from the data.** The fictional sample portfolio is a graveyard of arch headstones in WebGL (three.js via React Three Fiber): bets that pay back within five years stand upright under a column of indigo light whose height is proportional to their NPV; those that never do lean, sink and crack, tinted coral. Each stone is carved with its initiative's name and verdict (procedural stone textures and inscriptions drawn on a canvas), and the scene has drifting mist, moonlight rim lighting and a camera that glides in on load. Hover or tap a stone for its name, verdict and NPV. It loads after the page, pauses when scrolled away, stays still for visitors who ask for reduced motion, and is skipped where WebGL is unavailable; the survival curve below it gives the same information as text.
- **A landing page you can play with, where every number is the engine's.** The headline cycles through what a bet can do (pay off, stall, flatline); the survival curve tours the portfolio until you take over; a break-even race draws each sample's cumulative cash flow as you scroll to it; a verdict lab re-runs a sample through the real engine as you resolve risks or change cost and adoption (resolve fraud detection's compliance risk and it moves from Reassess to Pilot first); and a quick estimator recalculates NPV, ROI and payback as you move sliders. Going into the demo uses the browser's View Transitions API: the page cross-fades and the arch logo glides from the landing header into the dashboard sidebar; sections below the hero fade in as they scroll into view. Motion stops for visitors who ask their device for reduced motion, and the tour can be paused.
- **Restraint over decoration.** Bordered panels without shadows; one display face (Bricolage Grotesque) for headings and figures, one text face (Figtree) for everything else, both self-hosted.
- **Colour is never the only signal.** A colour-blindness validator rejected my first four-colour palette for the recommendations, so each verdict uses a validated shade *and* its own shape. *Do not pursue* is a small headstone.

![Evaluation page](screenshots/evaluation.png)

## System architecture

```
Browser ─▶ Next.js (TypeScript, Tailwind, Recharts) ─/api proxy─▶ FastAPI (Python)
                                                                   ├─ calculation engine (pure functions)
                                                                   ├─ services · reports (PDF/CSV) · optional LLM
                                                                   └─ PostgreSQL (SQLAlchemy 2.1, Alembic)
```

The financial engine has no web or database imports, so it is tested in isolation and is the single source of truth. The browser never calculates a financial figure and never calls the API directly: Next.js proxies `/api`, so no backend URL or secret reaches the client.

## Database architecture

Normalised PostgreSQL schema: workspaces, initiatives, criteria and weights, scores, scenarios with financial assumptions, risks, and evaluation runs with projections and recommendations. Business rules are enforced in the database too: range CHECKs, "one base scenario" and "one default weight set" partial unique indexes, and a deferred trigger requiring weights to total 100. One deliberate denormalisation: each evaluation stores a JSON snapshot of its inputs, so history stays true after edits. Least-privilege roles separate the schema owner from the runtime app. See the [ER diagram](04-database-design.md).

## Financial methodology

- NPV discounts each year's net cash flow at the chosen rate; benefits and operating costs start at go-live and are pro-rated for a partly live year.
- **Revenue is not profit:** revenue without a contribution margin is excluded and the evaluation is marked incomplete. My first version silently assumed a 100% margin; fixing that was the most important correction in the project.
- **Portfolio ROI comes from totals**, not an average of percentages.
- **Guardrails:** negative NPV can't be "Pursue"; an unresolved critical risk caps the recommendation at "Reassess". In the sample data, the fictional fraud-detection project has the best NPV but is held at Reassess by an open regulatory risk, and the app says exactly why.

Full formulas: [financial methodology](05-financial-formulas.md).

## Responsible AI

The optional assistant explains results; it never produces them. It receives only the visitor's own saved evaluation data, user text is fenced as data, and output is shown as labelled plain text that is never saved into evaluations or reports. Every number it quotes is checked against the saved results, and anything unmatched is flagged as unverified. The screenshot below uses a **stub test model** that deliberately invents a figure, to show the check working. It is not output from a real AI model. Details: [responsible AI](responsible-ai.md).

![Assistant guardrail with a stub test model](screenshots/assistant.png)

## Technical challenges

| Challenge | What I learned |
|---|---|
| Brand-new evaluations showed as "stale" | PostgreSQL's `now()` is the transaction start time; mixing it with application timestamps breaks comparisons. All timestamps now come from one clock. |
| Least-privilege migrations failed | Creating the `pgcrypto` extension needs admin rights. The fix was a separate bootstrap step, discovered only because I tested with a restricted role. |
| A screen-reader label widened phone pages to 660px | Absolutely positioned elements escape a scroll container unless it is their containing block. Now covered by an overflow test at four screen widths. |
| Accessibility audit failures | axe-core found contrast at 4.2:1 (AA needs 4.5), a missing landmark and invalid list markup. Fixed, and now an automated test in both themes. |
| Keeping AI honest | Prompts alone aren't enough, so the app verifies every number the model returns against the evaluation data. |

## Testing results

Latest run on December 10, 2026:

| Suite | Result |
|---|---|
| Backend: engine, API and PostgreSQL integration | **132 passed** |
| End-to-end in Chromium, including axe accessibility audits (light and dark) and overflow checks at 390, 768, 1024 and 1440px | **18 passed** |
| TypeScript check and Next.js production build | Pass |
| Dependency audits (`pip-audit`, `npm audit`) | 0 known vulnerabilities |

A GitHub Actions workflow runs all of these on every push. Its first runs on GitHub caught two problems the local runs had missed (an unreliable test wait and a backend bug where the database commit ran after the response); both were fixed, and all four jobs passed on GitHub on December 10, 2026. No usability testing with real users has been done yet.

![Executive PDF report, page 1 (fictional data)](screenshots/report-pdf.png)

## Known limitations

- The financial model is annual and pre-tax: no depreciation, inflation or terminal value, and benefits are flat once live.
- Scores are human judgements made consistent, not objective truths. Default weights are this project's choices.
- There are no user accounts yet. The public demo uses anonymous, isolated workspaces.
- Rate limits are in memory, so they suit a single server instance only.
- Hosted on free plans: the API sleeps when idle, so the first request after a quiet spell takes about a minute. No real-user feedback yet.

## Roadmap

1. Usability sessions with three to five finance and MIS students or professionals; publish the findings, including problems.
2. Benefits tracking: compare realised results against the evaluation.
3. Accounts and team workspaces; nonce-based CSP; shared rate-limit store.
4. Adoption ramp curves and sensitivity charts.

## What I would say in an interview

The hardest part wasn't the code. It was being honest about uncertainty: showing "n/a" instead of a misleading zero, refusing to treat revenue as profit, letting a risk override a good NPV, and checking an AI's numbers instead of trusting them. That is the same discipline good investment decisions need.

**Tech:** Next.js · TypeScript · Tailwind CSS · Recharts · FastAPI · Pydantic · SQLAlchemy · Alembic · PostgreSQL · ReportLab · pytest · Playwright · axe-core · GitHub Actions
