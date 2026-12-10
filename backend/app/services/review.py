"""
Rule-based assumption review. Deterministic, no AI: always available.

Each rule flags an input pattern that commonly makes AI business cases unreliable.
The findings are shown in the app and also given to the optional AI assistant as context.
"""

from __future__ import annotations

from typing import Optional

from app.db.models import Initiative
from app.services import initiatives as svc


def _f(severity: str, code: str, message: str, field: Optional[str] = None) -> dict:
    return {"severity": severity, "code": code, "message": message, "field": field}


def review(ini: Initiative) -> list[dict]:
    out: list[dict] = []
    base = svc.base_scenario(ini)
    a = base.assumptions if base else None
    c = svc.completeness(ini, {})
    for m in c["missing"]:
        out.append(_f("required", "missing_input", f"Missing before evaluation: {m}."))
    if a is not None:
        rev, margin = float(a.annual_revenue_impact), a.revenue_margin
        if rev and margin is None:
            out.append(_f("required", "margin_missing", "A revenue impact is entered without a contribution margin, so revenue is "
                          "excluded and the evaluation is incomplete.", "revenue_margin"))
        if rev and margin is not None and float(margin) >= 0.9:
            out.append(_f("warning", "margin_high", f"A {float(margin):.0%} contribution margin treats nearly all new revenue as "
                          "profit. Check it against the product's actual margin.", "revenue_margin"))
        if float(a.adoption_rate) >= 1:
            out.append(_f("warning", "adoption_full", "Adoption is set to 100%. Few tools reach every intended user; consider a "
                          "rate based on pilot data.", "adoption_rate"))
        if float(a.monthly_operating_cost) == 0 and float(a.implementation_cost) > 0:
            out.append(_f("warning", "no_opex", "No operating cost is entered. AI systems usually carry licence, cloud, "
                          "monitoring and support costs.", "monthly_operating_cost"))
        if ini.timeline_months and a.implementation_delay_months == 0:
            out.append(_f("warning", "delay_vs_timeline", f"The timeline is {ini.timeline_months} months but benefits start "
                          "immediately (0 months to go-live).", "implementation_delay_months"))
        elif ini.timeline_months and a.implementation_delay_months + 3 < ini.timeline_months:
            out.append(_f("info", "delay_vs_timeline", f"Go-live is set to {a.implementation_delay_months} months, shorter than "
                          f"the {ini.timeline_months}-month timeline.", "implementation_delay_months"))
        if float(a.productivity_multiplier) > 1.2:
            out.append(_f("warning", "productivity_high", "The productivity multiplier raises savings above the estimate. "
                          "Document why.", "productivity_multiplier"))
        if float(a.discount_rate) < 0.05:
            out.append(_f("info", "discount_low", "A discount rate below 5% is low for a technology investment and flatters NPV.",
                          "discount_rate"))
        if a.horizon_years > 5:
            out.append(_f("info", "horizon_long", "Horizons beyond 5 years are uncertain for AI systems, which are often "
                          "replaced or re-platformed sooner.", "horizon_years"))
        if not a.assumption_notes:
            out.append(_f("info", "no_sources", "No notes explain where the financial estimates came from.", "assumption_notes"))
    if not ini.risks:
        out.append(_f("warning", "no_risks", "No risks are recorded. Every AI initiative carries at least data, accuracy and "
                      "adoption risk."))
    for r in ini.risks:
        if r.probability * r.impact >= 15 and r.status != "resolved" and not r.mitigation_plan:
            out.append(_f("warning", "critical_unplanned", f"Critical risk '{r.category_key.replace('_', ' ')}' has no mitigation plan."))
    scores = {x.criterion.key: float(x.raw_score) for x in ini.scores}
    if scores.get("data_readiness", 0) >= 7 and not ini.data_availability:
        out.append(_f("info", "data_unexplained", "Data readiness is rated high but data availability is not described."))
    order = {"required": 0, "warning": 1, "info": 2}
    return sorted(out, key=lambda x: order[x["severity"]])
