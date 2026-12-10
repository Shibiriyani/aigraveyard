# Competitor & Alternative Research

**Research date:** December 10, 2026 (all sources accessed on this date).
**Method:** desk research on public sources only: vendor product and documentation pages, vendor press releases, and independent catalogues (OECD.AI, UK government, Gartner Peer Insights, Wikipedia). No demos, trials or interviews were used. This replaces the plan in `02-competitor-research-plan.md` for the desk-research step. Interviews (step 3 of that plan) have not been done.

**Reading the matrix.**
- ✓ = the capability is described in the cited public source.
- ◐ = partly or generically described.
- ? = **not found in the pages reviewed**. This does not mean the product lacks it.

Vendor claims are reported as vendor claims and were not independently verified.

## 1. Products reviewed

### AI governance platforms

**Credo AI.** An enterprise AI governance platform. Its Responsible AI Governance Platform uses "Policy Packs" for documentation requirements and an AI Registry; from use-case context it recommends risk scenarios and mitigating controls, and it can generate reports on a use case ([UK government AI assurance case study](https://gov.uk/ai-assurance-techniques/credo-ai-responsible-ai-governance-platform)). At the 2023 launch of the AI Registry, Credo AI said customers could use it to find high-risk AI use cases and to prioritise AI initiatives by risk-to-revenue potential ([Business Wire, July 2023](https://www.businesswire.com/news/home/20230727929933/en)). Its current product page describes shadow-AI discovery, an AI registry, risk management, compliance, monitoring and business insights ([credo.ai/product](https://www.credo.ai/product)).

**IBM watsonx.governance.** IBM describes it as an AI assurance layer combining AI-specific governance with enterprise governance, risk and compliance (GRC) across hybrid environments ([ibm.com](https://www.ibm.com/governance/manage_business_terms.html)). IBM announced a SageMaker integration for risk assessment and model approval workflows ([IBM, December 2024](https://www.ibm.com/new/announcements/ibm-unveils-watsonx-governance-2-1-to-transform-your-ai-governance-experience)). Its documentation describes a Governance console (an integrated GRC suite) that collects metadata about foundation and machine-learning models and supports governance workflows ([IBM Docs](https://www.ibm.com/docs/SSLSRPV_2.4.x/svc-watsonxgov/wxgov-console.html)). IBM's product pages also mention business value tracking ([ibm.com/governance/ai-risk](https://www.ibm.com/governance/ai-risk)).

### Technology investment management

**IBM Apptio.** Technology Business Management (TBM) SaaS for IT financial management, FinOps and strategic portfolio management, aimed at connecting technology spend to business value ([ibm.com/products/apptio](https://ibm.com/products/apptio)). IBM describes combining Apptio with Planning Analytics for forecasting, variance analysis and scenario modelling of IT investment ([IBM blog](https://www.ibm.com/new/product-blog/it-spend-value-planning-analytics)).

### Enterprise portfolio management

**ServiceNow Strategic Portfolio Management (SPM).** Strategic Planning supports pre-defined scoring frameworks (one documented formula is (User Business Value + Time Criticality + Risk Reduction) ÷ Job Size) and custom scoring frameworks ([ServiceNow Docs](https://www.servicenow.com/docs/r/4Pll~Vzr5Rr79UNYLnUdJw/uA9xGVsMqx53WXPLiVf49w)). Demand Management includes a demand workbench for scoring and comparison ([servicenow.com](https://www.servicenow.com/products/demand-management.html)).

**Planview Portfolios.** Its documentation describes prioritisation and scenario analysis that models investment and capacity-planning scenarios in a what-if environment before publishing an investment plan ([Planview Customer Success Center](https://success.planview.com/capabilities/Prioritization_and_Scenario_Analysis/Process_flows)). Gartner Peer Insights lists scenario planning, investment prioritisation, capacity planning, demand management and financial planning, and an AI capability named Planview Anvi ([Gartner Peer Insights](https://www.gartner.com/reviews/product/planview-portfolios)).

### AI readiness assessment

**Cisco AI Readiness Index assessment tool.** A free online assessment across six pillars (Strategy, Infrastructure, Data, Governance, Talent, Culture) that places an organisation in one of four readiness levels ([cisco.com](https://www.cisco.com/c/m/en_us/solutions/ai/readiness-index/assessment-tool.html), [cisco.com/go/aiassessment](https://cisco.com/go/aiassessment)).

**Microsoft AI Readiness Wizard.** A free questionnaire. Based on ten answers, it suggests the next area to focus on and resources to use ([adoption.microsoft.com](https://adoption.microsoft.com/ai-readiness-wizard/)).

### AI opportunity prioritisation (frameworks and tools)

**Microsoft business-envisioning guidance.** Public guidance that evaluates AI use cases on business value, user experience or demand, and technical feasibility before prioritising them ([Microsoft Learn](https://learn.microsoft.com/he-il/microsoft-cloud/dev/copilot/isv/business-envisioning)).

**Analyst tools (paywalled).** Gartner publishes an "AI Use-Case Assessment for Executives" tool (July 2025) and a "Finance AI Use Case Prioritization Model" (January 2025) ([Gartner](https://www.gartner.com/en/documents/6694235), [Gartner](https://www.gartner.com/en/documents/6110627)). Forrester publishes a "Use Case Prioritization And Feasibility Tool" for comparing use cases on priority and feasibility ([Forrester](https://www.forrester.com/report/use-case-prioritization-and-feasibility-tool/RES180836)). Their contents are client-only and were not reviewed.

**Spreadsheet templates.** Publicly shared templates score use cases on weighted criteria such as business value, technical feasibility, strategic alignment and inverse risk (example: [Google Sheets template](https://docs.google.com/spreadsheets/d/1N-Sl-tSsoKplN0EpP1Vpaut6YPjGE5Ry/edit)). These are the "status quo" alternative.

### Financial decision-support software

**Anaplan (capital planning).** Anaplan's capital-planning brief describes prioritising investment opportunities by ROI, risk analysis and strategic alignment ([Anaplan solution brief, PDF](https://anaplan.com/content/dam/anaplan/assets/documents/solution-brief/anaplan-capital-planning-solution-brief.pdf)). A datasheet describes what-if scenario modelling ([Anaplan datasheet, PDF](https://www.anaplan.com/content/dam/anaplan/assets/documents/datasheet/anaplan-project-cost-planning-application-datasheet.pdf)). Its public-sector capital-planning brief mentions version control and a clear audit trail ([Anaplan public-sector brief, PDF](https://www.anaplan.com/content/dam/anaplan/assets/documents/solution-brief/capital-project-planning-public-sector-solution-brief.pdf)).

**TransparentChoice.** Project prioritisation using the Analytic Hierarchy Process (AHP), overlaying risk, effort or cost on value scores ([transparentchoice.com](https://www.transparentchoice.com/products/project-portfolio)). A public tutorial shows criteria weights, sensitivity analysis and a score-versus-cost chart ([SlideShare tutorial](https://fr.slideshare.net/TransparentChoice/how-to-prioritize-and-select-projects-with)).

**1000minds.** Web-based multi-criteria decision-making and conjoint analysis using the patented PAPRIKA method ([1000minds](https://www.1000minds.com/paprika), [Wikipedia](https://en.wikipedia.org/wiki/1000minds)).

## 2. Comparison matrix

| Capability | Credo AI | watsonx.gov | Apptio | ServiceNow SPM | Planview | Cisco / Microsoft readiness | Anaplan | TransparentChoice | 1000minds | Spreadsheet template | **AIgraveyard** |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Inventory of AI use cases / initiatives | ✓ | ✓ | ? | ◐ (generic demands) | ◐ (generic) | n/a | ? | ◐ (generic projects) | ◐ | ◐ | ✓ |
| Weighted, configurable scoring | ◐ (sort by value/impact) | ? | ? | ✓ | ✓ | ◐ (fixed questions) | ◐ | ✓ (AHP) | ✓ (PAPRIKA) | ✓ | ✓ |
| AI-specific risk register / controls | ✓ | ✓ | ? | ? | ? | ◐ (governance pillar) | ? | ? | ? | ◐ | ✓ (10 categories) |
| NPV / IRR / payback per initiative | ? | ? | ◐ (financial mgmt) | ? | ◐ (financial planning) | n/a | ◐ (ROI) | ? | ? | ◐ (manual) | ✓ |
| Scenario / what-if analysis | ? | ? | ✓ | ? | ✓ | n/a | ✓ | ✓ (sensitivity) | ? | ◐ | ✓ |
| Risk can override a favourable score | ? | ? | ? | ? | ? | n/a | ? | ? | ? | ? | ✓ |
| Published, reproducible formulas | ? | ? | ? | ✓ (one documented formula) | ? | ? | ? | ◐ (AHP is public) | ◐ (method published) | ✓ | ✓ |
| Audit trail of evaluations | ◐ (custom reports) | ✓ (lifecycle tracking) | ? | ? | ◐ (baseline vs scenario) | n/a | ✓ (stated in public-sector brief) | ? | ? | ✗ | ✓ |
| Free, self-hostable, open code | ? | ? | ? | ? | ? | free questionnaire | ? | ? | ? | ✓ | ✓ |
| Enterprise integrations described | ✓ ([integrations](https://www.credo.ai/integrations)) | ✓ (e.g. Amazon SageMaker) | ? | ◐ (platform) | ◐ | n/a | ◐ | ◐ (Jira, Azure DevOps per Capterra) | ✗ (standalone, per a user review) | ✗ | ✗ |

`n/a` = outside that product's purpose. Pricing was not compared: most enterprise vendors do not publish list prices on the pages reviewed.

## 3. What the evidence suggests (market gaps, stated cautiously)

1. **Governance and value sit in different tool categories.** The governance platforms reviewed (Credo AI, watsonx.governance) put risk and compliance first, although both mention business value. The portfolio and finance tools reviewed (ServiceNow, Planview, Apptio, Anaplan) focus on investment and capacity but, in the pages reviewed, do not describe AI-specific risk categories. A tool that puts an AI-specific risk register, a weighted scorecard and discounted-cash-flow metrics on one screen for one initiative is a plausible niche. **This is not a claim that no such product exists.** Credo AI's "risk-to-revenue" prioritisation, in particular, overlaps with the idea.
2. **Transparency of the method.** Several vendors describe their scoring (ServiceNow's formula, AHP, PAPRIKA), but the pages reviewed rarely publish how financial metrics feed the recommendation. AIgraveyard publishes every formula and stores the engine version with each result.
3. **Entry cost.** The readiness tools are free but assess the organisation, not individual business cases. The analyst prioritisation tools are paywalled. A free, open tool for evaluating a specific initiative may suit students, small businesses and consultants. This is a hypothesis to test with users, not a finding.

## 4. Positioning (revised from the hypothesis)

> AIgraveyard is a free, open-source evaluation workbench that combines a weighted scorecard, discounted-cash-flow analysis and an AI-specific risk register for individual AI initiatives, with every formula published and every evaluation saved. It is a learning and decision-support tool. It does not replace enterprise governance (e.g. Credo AI, watsonx.governance) or portfolio platforms (e.g. ServiceNow SPM, Planview), which offer integrations, workflows and scale it does not attempt.

## 5. Limitations of this research

- Public marketing and documentation pages only. Features behind logins, in demos or in recent releases may be missing.
- "?" marks are frequent and mean "not found", not "absent".
- No pricing comparison, no hands-on testing, no user interviews yet.
- Vendor statistics quoted on vendor pages (for example efficiency improvements) are vendor claims and were deliberately not repeated here.
