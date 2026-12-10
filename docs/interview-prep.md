# Interview Preparation: AIgraveyard

Thirty-six questions an interviewer might ask, grouped by topic, with answers grounded in what the project actually does. Use them to practise explaining decisions in your own words, not as a script to memorise.

---

## A. Product and business value

**1. What problem does AIgraveyard solve, in one sentence?**
It gives teams a consistent, explainable way to decide whether a proposed AI initiative is worth funding *before* money is spent, combining a weighted scorecard, a discounted-cash-flow analysis and an AI-specific risk assessment into one recommendation.

**2. Who is the user, and how did that shape the product?**
Executives, financial analysts, consultants and innovation teams. Executives need a verdict and the reasons, so the evaluation page leads with the recommendation and a numbered "why". Analysts need the numbers, so the financial page shows every year's cash flow and the formulas filled in with real values. Consultants need to adapt the framework, so weights and thresholds are configurable.

**3. Why the name?**
Many AI pilots never reach production: they end up in a "graveyard". The tool's job is to decide which ideas deserve to live. The *Do not pursue* verdict is drawn as a small headstone, so the metaphor carries meaning instead of being decoration.

**4. How is this different from existing products?**
In my desk research, governance platforms such as Credo AI and IBM watsonx.governance focus on risk and compliance, and portfolio tools such as ServiceNow SPM, Planview and Anaplan focus on investment and capacity. I didn't find AI-specific risk categories described in the portfolio tools' public pages. AIgraveyard puts both on one screen for one initiative, with published formulas. I'm careful not to claim it's unique: Credo AI, for example, describes prioritising use cases by risk-to-revenue. The full matrix with sources is in `docs/competitor-research.md`.

**5. What would you measure to know whether it works?**
For a real deployment: time from proposal to decision, how often teams change their recommendation after scenario analysis, and, most importantly, whether funded initiatives realise the benefits estimated at evaluation. That needs benefits tracking, which is on the roadmap. I haven't run a pilot, so I don't claim any of these outcomes.

**6. What is the business model, if any?**
It's a portfolio project, not a business. If it were one, the natural path would be an open-source core with a hosted team version (accounts, single sign-on, audit export, integrations), because enterprises pay for integration and governance, not for formulas.

## B. Financial modelling

**7. Walk me through how NPV is calculated here.**
Year 0 is the implementation cost, as a negative cash flow. For each year, the gross benefit is adoption × (savings × productivity + revenue × contribution margin), minus 12 × monthly operating cost, multiplied by the share of the year the system is live. Each year's net cash flow is divided by (1 + r)^t, and NPV is the sum. The textbook example (−100, then 50 a year for three years at 10%) gives 24.34, and that exact case is a unit test.

**8. Why is ROI sometimes "n/a" instead of a number?**
ROI divides by the investment. With zero investment it's undefined, and showing 0% or infinity would mislead. The engine returns `null` plus a reason; the UI shows "n/a" with the explanation; CSV leaves the cell blank. "Never display an undefined metric as zero" is tested at the engine, API, PDF and browser levels.

**9. When do you not report IRR?**
When cash flows don't change sign exactly once. With no sign change there is no IRR; with several changes there can be several valid IRRs. In those cases the app reports NPV only. IRR is found by bisection, which always converges when there's a single sign change.

**10. Why does revenue need a contribution margin?**
Revenue isn't profit. Version 0.1 silently assumed a 100% margin, which overstated benefits. Now, if revenue impact is entered without a margin, the revenue is excluded, the evaluation is marked incomplete and the recommendation is capped at Reassess until a margin is provided. An explicit 0% margin is allowed.

**11. How do you calculate portfolio ROI, and why not average the ROIs?**
(Sum of net benefits − sum of investments) ÷ sum of investments. Averaging percentages gives a small project with a huge ROI the same weight as a large one. There is a test asserting the portfolio ROI differs from the simple average for the sample data.

**12. What does break-even tell an executive?**
Two things: the smallest steady annual net benefit that gives NPV = 0, and the lowest adoption rate that does. If break-even adoption is 65% and the plan assumes 70%, the case is fragile. That's often more useful than the NPV itself.

**13. What are the model's biggest simplifications?**
Annual periods with end-of-year discounting, no taxes, depreciation, inflation or terminal value, and flat benefits once live (no adoption ramp). They're documented, and scenarios exist to stress-test them.

**14. How do scenarios work?**
Each initiative has one base case and up to nine variations. The optimistic and pessimistic presets adjust costs, benefits, operating costs, adoption and delay by documented percentages. Scenario results are computed live with the same engine. Only base-case evaluations feed the dashboard, so a what-if never silently changes the portfolio view.

## C. Weighted scoring and recommendations

**15. How is the 0–100 score calculated?**
Eight criteria are rated 1–10. Two, complexity and risk exposure, are rated "naturally" (10 = bad) and flipped with 11 − rating. Each favourable rating is mapped to 0–1 with (rating − 1) / 9 and multiplied by its weight; weights total 100. Using (x − 1)/9 instead of x/10 means the worst possible case scores 0, not 10.

**16. Why ask users to rate complexity "the natural way" and flip it in code?**
People make fewer mistakes rating "how complex is this?" than "how simple is this?". Flipping in code keeps the user's task intuitive and the maths consistent, and the breakdown shows "rated 7, flipped to 4" so nothing is hidden.

**17. How can a risk override a good score?**
The score sets a starting band (Pursue / Pilot first / Reassess / Do not pursue). Guardrails can only lower it: negative NPV caps it at Pilot first, and an unresolved critical risk (probability × impact ≥ 15) caps it at Reassess. In the sample data, fraud detection has the best NPV but a critical regulatory risk, so it's Reassess, and the page says exactly why.

**18. Isn't weighted scoring subjective?**
Yes. The ratings are judgements. The tool doesn't make them objective; it makes them explicit, consistent and auditable. Every point is traceable, and changing the weights shows how sensitive the ranking is. I'd rather be transparent about subjectivity than hide it inside a single number.

## D. Database (PostgreSQL)

**19. Describe the data model.**
Organizations (workspaces) own initiatives. Initiatives have scores (one row per criterion), scenarios (each with one set of financial assumptions), risk assessments and evaluation runs. Runs have projections and a recommendation. Criteria and risk categories are reference tables; weights live in criteria sets. It's normalised to 3NF, with one deliberate exception (below).

**20. Why store a JSON snapshot in `evaluation_runs` if the data is normalised?**
History must show what the inputs *were*, even after someone edits them. That's a standard audit-log pattern: normalised tables for current state, immutable snapshots for history. Edits mark the latest run "stale" rather than rewriting it.

**21. Which business rules does the database enforce itself?**
CHECK constraints on every range, a partial unique index for "one default weight set per org" and "one base scenario per initiative", a generated column for severity, and a deferred constraint trigger that checks weights total 100 at commit. Deferred, because updating several weights one row at a time would otherwise fail midway.

**22. What is `DISTINCT ON`, and why does it matter for your dependency versions?**
PostgreSQL's `DISTINCT ON (initiative_id) … ORDER BY initiative_id, run_at DESC` returns the latest run per initiative in one query. The code uses `sqlalchemy.dialects.postgresql.distinct_on`, which exists from SQLAlchemy 2.1, so the requirements pin SQLAlchemy 2.1.10 and the security review documents why.

**23. How are migrations handled?**
Alembic revisions that each run a reviewed SQL file, with matching down files. CI applies, rolls back and re-applies them on every push. In production they run at start-up, optionally as a separate schema-owner role.

**24. What is least privilege here?**
Two roles: a migrator that owns the schema, and an app role that can only read and write rows. Testing it caught a real problem: migration 0001 creates the `pgcrypto` extension, which the restricted role can't do. The fix was a bootstrap script run by an admin first.

## E. REST API and FastAPI

**25. Why FastAPI?**
Typed request models with automatic validation and OpenAPI docs, a clean dependency-injection system (database session, workspace), and Python, which suits the financial engine. The engine is pure functions with no FastAPI imports, so it can be tested in isolation.

**26. How is the backend layered?**
Routers (HTTP only) → services (business operations, transactions) → engine (pure calculations) and ORM models. One database session per request: it commits on success and rolls back on any error, so a failed request never leaves half-written data.

**27. How do errors reach the client?**
Every error has the same shape: `{"detail": [messages]}`. 404 for missing or other-workspace ids, 409 for conflicts, 422 for validation, 429 for limits with `Retry-After`, 503 when the assistant is unconfigured, and a generic 500 with a reference id that is also logged.

## F. Next.js frontend

**28. Why does the browser never call FastAPI directly?**
Next.js rewrites `/api/*` to the backend on the server. The browser sees one origin, so there's no CORS in normal use, no backend URL in client code, and the strict CSP can say `connect-src 'self'`.

**29. Where do calculations happen in the UI?**
Nowhere. The frontend formats and displays what the API returns. Even the wizard's live preview calls the backend. That guarantees the screen, PDF, CSV and API always agree.

**30. What accessibility work did you do?**
An axe-core audit of 10 pages in light and dark themes, which is now an automated test. It found real issues that I fixed: 4.2:1 text contrast (WCAG AA needs 4.5), a notice bar outside any landmark, unlabelled duplicate sidebars, invalid `<dl>` nesting, and an icon inside a `<label>` that made screen readers announce the wrong field name. Recommendations use shape as well as shade, because a colour-blind-safety validator rejected a four-hue palette.

## G. Security

**31. How do you isolate public demo visitors without accounts?**
Each visitor gets a workspace identified by a random 256-bit token; only its SHA-256 hash is stored. Every query filters by workspace, and foreign ids return 404 rather than 403. Tests check that one visitor can't read, edit, evaluate, export or query the assistant about another visitor's data.

**32. How do you prevent abuse of a free public demo?**
Rate limits per token or IP, per-IP and global limits on creating demos, a cap on active demo workspaces, request-size limits, per-workspace caps on initiatives, scenarios and saved evaluations, and automatic expiry. I'm open about the weak spot: the limiter is in memory, and per-IP limits behind proxies can be spoofed, so the global caps are the real backstop.

**33. How do you prevent SQL injection and XSS?**
Only parameterised SQLAlchemy expressions, and sort columns from an allow-list. React escaping, no user HTML, AI output shown as plain text, escaped PDF markup, CSV formula-injection guarding, and a strict CSP. The remaining gap, `'unsafe-inline'` scripts, is documented.

## H. Testing and quality

**34. How do you know the numbers are right?**
Four layers. Engine unit tests use hand-calculated cases. Integration tests check that values stored in PostgreSQL equal a direct engine call for every sample initiative. Report tests parse the generated PDF and CSV and compare them with the API. Browser tests compare dashboard tiles with API values.

**35. Tell me about a bug your tests caught.**
New evaluations appeared "stale" the moment they were created: PostgreSQL's `now()` returns the transaction start time, while edits were stamped later by the Python clock. All timestamps now come from one clock. Another: a screen-reader-only label in a table escaped its scroll container and made the page 660px wide on phones. Fixed with one CSS rule, now protected by an overflow test at four screen widths.

## I. Responsible AI

**36. How do you stop the assistant from inventing numbers?**
Three ways, and I'm honest that none is perfect. Grounding: the prompt contains only the saved results and forbids new figures. Verification: every number in the answer is checked against those results, and unmatched numbers are flagged as unverified. Separation: AI text is labelled, shown in a distinct panel, never saved into evaluations, and excluded from PDF reports. Tests use a stub model that deliberately invents a figure, to prove the flag works. The check can't tell whether a real number is used in the wrong context, and that limitation is documented.
