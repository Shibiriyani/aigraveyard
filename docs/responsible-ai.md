# Responsible AI in AIgraveyard

AIgraveyard evaluates AI investments, and it also contains an optional AI feature. Both raise responsible-AI questions.

## 1. The core decision path uses no AI

Scores, financial metrics, risk levels and recommendations come from a deterministic Python engine. The formulas are published ([financial formulas](05-financial-formulas.md), [scoring](06-scoring-and-recommendations.md)) and unit-tested. Every saved evaluation records its engine version and a frozen copy of its inputs. With no API key configured, everything except the assistant works, including reports and the rule-based assumption check.

## 2. Guardrails on the optional assistant

| Risk | Control | Evidence |
|---|---|---|
| Invented financial figures | The model receives the saved results as JSON and is told to use only those numbers. Every number in its answer is extracted and compared with the context; unmatched numbers are listed as **unverified** next to the answer. | `test_assistant_is_grounded_labelled_and_figures_checked`, `test_figure_checker_units`, E2E with a stub model |
| AI output mistaken for engine output | Responses carry `ai_generated: true` and a disclaimer. They appear in a dashed, labelled panel, are never written into evaluations or reports, and the PDF states that it contains no AI-generated text. | UI and report code; E2E checks the label |
| Overriding the engine | The prompt says the recommendation comes from the engine and must not be changed. The app ignores anything the model says about the verdict. | `services/assistant.py` |
| Prompt injection through user text | Initiative descriptions and questions are passed inside `<user_text>` tags, and the model is told not to follow instructions inside them. The output is plain text and cannot trigger actions. | Code review. This lowers the risk but does not eliminate it. |
| Data leakage across visitors | Context is built only from the requesting workspace. | `test_assistant_never_sees_other_workspaces` |
| Over-reliance | Disclaimer on every answer; the "Strategy assistant" page explains the limits; the rule-based check is offered as a deterministic alternative. | UI |
| Cost and abuse | Per-workspace hourly limit, length limits on inputs, provider timeout. | `ASSISTANT_PER_HOUR`, tests |
| Key exposure | Key held server-side only, never logged or returned. | Security review §8 |

**What the figure check cannot do.** It confirms that a quoted number appears somewhere in the evaluation data. It does not confirm that the number is used in the right context (e.g. calling the NPV the ROI). Qualitative suggestions such as use cases and mitigations are not verified at all. They are labelled as suggestions for a human to judge.

## 3. Limits of the method itself

- Weighted scores turn human judgements into numbers. That makes the judgements consistent and visible, not objective.
- Default weights and thresholds are this project's choices, not an industry standard. Settings exist so organisations can set their own.
- The financial model is deliberately simple (annual, pre-tax, flat benefits). Scenarios and break-even analysis show how sensitive the answer is; they do not make it certain.
- A good score is not a guarantee that a project will succeed, and a poor score does not mean it can never be worthwhile.

## 4. Honesty in the portfolio presentation

- All sample data is fictional and labelled as such: in the app banner, on every sample row, in PDF headers and in the CSV `is_sample` column.
- No user numbers, adoption, savings or testimonials are claimed anywhere in the project.
- Test results are reported from actual runs, with dates.
