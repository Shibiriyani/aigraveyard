# Competitor & Alternative Research Plan

> **Update (December 10, 2026):** the desk-research step has been carried out. See [competitor-research.md](competitor-research.md) for the sourced matrix and findings. Interviews have not been done yet.

**Goal:** understand how organizations evaluate AI investments today, so AIgraveyard's positioning is grounded in evidence rather than assumption.

> This is a *plan*. Findings will be recorded in `docs/research/` as they are gathered, with sources. Nothing below is a claim about any product's features until verified.

## 1. Research questions

1. What tools or methods do teams use today to decide whether to fund an AI initiative?
2. Which of those combine **financial analysis + scoring + risk** in one place, and which handle only one?
3. How do existing tools explain their recommendations (if at all)?
4. Where do evaluators lose time or confidence in the current process?
5. What would make a consultant or analyst trust an automated recommendation?

## 2. Categories to examine (candidates to verify)

| Category | Examples to research | Why it is relevant |
|---|---|---|
| Strategic portfolio / project portfolio management (SPM/PPM) | ServiceNow SPM, Planview, Microsoft Project / Planner | Prioritise and fund projects generally — are AI-specific risks covered? |
| Innovation / idea management | Brightidea, HYPE Innovation, Qmarkets | Intake and scoring of ideas — how deep is the financial analysis? |
| AI governance & risk platforms | Credo AI, IBM watsonx.governance, Holistic AI | Strong on risk/compliance — do they address business value? |
| Consulting frameworks & templates | Published AI value/readiness frameworks from consultancies; business-case spreadsheet templates | The "status quo" most teams actually use |
| Generic BI + spreadsheets | Excel / Google Sheets models, Power BI dashboards | The default competitor: flexible but inconsistent and unaudited |

## 3. Method

| Step | Activity | Output |
|---|---|---|
| 1 | Desk research: product pages, documentation, public demos, analyst summaries (cite every source) | Feature matrix in `docs/research/feature-matrix.md` |
| 2 | Framework review: collect 3–5 published AI prioritisation or business-case frameworks | Comparison of criteria and weights they use |
| 3 | Informal interviews (5–8 people: classmates in finance/MIS, faculty, internship contacts) using the guide below | Anonymised notes; no names or employers recorded |
| 4 | Synthesis | Positioning statement and 3 differentiators, each backed by a finding |

## 4. Feature matrix template

| Capability | SPM/PPM | Idea mgmt | AI governance | Spreadsheet | AIgraveyard (planned) |
|---|---|---|---|---|---|
| Structured AI initiative intake | ? | ? | ? | Manual | ✓ |
| Weighted, configurable scorecard | ? | ? | ? | Manual | ✓ |
| NPV / IRR / payback | ? | ? | ? | Manual | ✓ |
| Scenario analysis | ? | ? | ? | Manual | ✓ (Phase 4) |
| AI-specific risk register | ? | ? | ? | Manual | ✓ (Phase 4) |
| Risk can override financials | ? | ? | ? | No | ✓ |
| Explained recommendation | ? | ? | ? | No | ✓ |
| Audit trail of evaluations | ? | ? | ? | No | ✓ |
| Free / no AI key required | ? | ? | ? | ✓ | ✓ |

`?` = to be verified with a cited source.

## 5. Interview guide (15 minutes)

1. Describe the last time your team decided whether to pursue an AI or automation project.
2. Who was involved, and what information did they look at?
3. How were costs and benefits estimated? Who checked them?
4. Were risks (privacy, accuracy, adoption) considered? How?
5. Looking back, what would you have wanted to know earlier?
6. If a tool gave you a recommendation, what would you need to see before trusting it?

## 6. Hypothesised positioning (to be tested)

> For analysts and consultants who need to justify AI investments, AIgraveyard is a free, explainable evaluation workbench that combines scoring, financial modelling and AI-specific risk in one auditable place. Unlike spreadsheets it is consistent and auditable; unlike AI-governance tools it starts from business value.

The hypothesis is rejected or refined based on steps 1–4.
