"""
Evaluation orchestration: load inputs from the database, run the tested engine,
and persist an immutable snapshot.

History is preserved by design: a run stores a copy of every input it used
(scores, weights, thresholds, assumptions, risks) plus the full engine output.
Later edits to the initiative or settings never modify earlier runs; they only
make the latest run "stale" until the initiative is re-evaluated.
"""

from __future__ import annotations

from dataclasses import asdict
from decimal import Decimal
from typing import Any, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import (EvaluationRun, FinancialProjection, Initiative, Organization, RecommendationRow, Scenario)
from app.engine import ENGINE_VERSION, finance, recommendation, risk, scoring
from app.config import settings
from app.errors import Conflict, NotFound, Unprocessable
from app.services import initiatives as svc
from app.services import settings as settings_svc

LEVEL_ORDER = ["None", "Low", "Medium", "High", "Critical"]


def _dec(x: Optional[float], places: int = 2) -> Optional[Decimal]:
    return None if x is None else Decimal(str(round(x, places)))


def find_scenario(ini: Initiative, scenario_id: Optional[str]) -> Scenario:
    if scenario_id is None:
        sc = svc.base_scenario(ini)
        if sc is None or sc.assumptions is None:
            raise Unprocessable("Financial assumptions are required before this initiative can be evaluated.")
        return sc
    sc = next((x for x in ini.scenarios if str(x.id) == str(scenario_id)), None)
    if sc is None:
        raise NotFound("Scenario not found.")
    if sc.assumptions is None:
        raise Unprocessable("This scenario has no financial assumptions.")
    return sc


def engine_inputs(ini: Initiative, sc: Scenario, overrides: Optional[dict] = None):
    scores = {x.criterion.key: float(x.raw_score) for x in ini.scores}
    fin_kwargs = sc.assumptions.as_engine_kwargs()
    if overrides:
        fin_kwargs.update({k: v for k, v in overrides.items() if v is not None})
    risks = [risk.RiskItem(r.category_key, r.probability, r.impact, r.status, r.mitigation_plan or "") for r in ini.risks]
    return scores, finance.FinancialInputs(**fin_kwargs), risks


def strengths_and_weaknesses(score: scoring.ScoreResult, fin: finance.FinancialResult) -> tuple[list[str], list[str]]:
    active = [c for c in score.contributions if c.weight > 0]
    strengths = [f"{c.name} rated {c.favourable_score:g}/10 (earns {c.points:.1f} of {c.weight:g} points)."
                 for c in sorted(active, key=lambda c: -c.points) if c.favourable_score >= 7][:3]
    weaknesses = [f"{c.name} rated {c.favourable_score:g}/10 (loses {c.weight - c.points:.1f} of {c.weight:g} points)."
                  for c in sorted(active, key=lambda c: -(c.weight - c.points)) if c.favourable_score <= 4][:3]
    if fin.npv > 0:
        strengths.append(f"Creates value at the chosen discount rate (NPV {fin.npv:,.0f}).")
    else:
        weaknesses.append(f"Does not recover its cost of capital (NPV {fin.npv:,.0f}).")
    if fin.payback_years is not None and fin.payback_years <= 2:
        strengths.append(f"Pays back in {fin.payback_years:.1f} years.")
    elif fin.payback_years is None:
        weaknesses.append("Does not pay back within the analysis horizon.")
    return strengths, weaknesses


def key_assumptions(fin_inputs: finance.FinancialInputs) -> list[str]:
    i = fin_inputs
    items = [
        f"Discount rate {i.discount_rate:.1%} over a {i.horizon_years}-year horizon; cash flows discounted at year end.",
        f"Adoption reaches {i.adoption_rate:.0%} of the expected benefit.",
        f"Go-live after {i.implementation_delay_months} month(s); benefits and operating costs start at go-live.",
        "Implementation cost is paid in full at the start (year 0).",
    ]
    if i.productivity_multiplier != 1:
        items.append(f"Savings scaled by a productivity multiplier of {i.productivity_multiplier:g}.")
    if i.annual_revenue_impact:
        items.append(f"Revenue impact converted to profit at a {i.revenue_margin:.0%} contribution margin."
                     if i.revenue_margin is not None else
                     "Revenue impact entered WITHOUT a contribution margin: revenue excluded and evaluation incomplete.")
    items.append("No taxes, depreciation, inflation or terminal value are modelled.")
    return items


def compute(ini: Initiative, sc: Scenario, ws: settings_svc.WorkspaceSettings,
            overrides: Optional[dict] = None) -> dict[str, Any]:
    """Run the engine. Raises Unprocessable with a clear list if inputs are incomplete."""
    scores, fin_in, risk_items = engine_inputs(ini, sc, overrides)
    try:
        score = scoring.score(scores, ws.weights)
        fin = finance.analyze(fin_in)
        risks = risk.assess(risk_items)
    except (scoring.ScoringError, finance.FinancialInputError, risk.RiskInputError) as e:
        raise Unprocessable(*e.errors)
    rec = recommendation.recommend(score.total, fin, risks, ws.thresholds, ws.rules)
    unresolved = [r for r in risks.risks if r.status != "resolved"]
    max_level = max((r.level for r in unresolved), key=LEVEL_ORDER.index, default="None")
    strengths, weaknesses = strengths_and_weaknesses(score, fin)
    return {
        "score": score.to_dict(),
        "financials": fin.to_dict(),
        "risks": risks.to_dict(),
        "recommendation": rec.to_dict(),
        "max_risk_level": max_level,
        "strengths": strengths,
        "weaknesses": weaknesses,
        "key_assumptions": key_assumptions(fin_in),
        "scenario": {"id": str(sc.id), "name": sc.name, "type": sc.scenario_type},
        "settings": {"weights": ws.weights, "thresholds": asdict(ws.thresholds), "rules": asdict(ws.rules)},
    }


def evaluate(s: Session, org: Organization, ini: Initiative, scenario_id: Optional[str] = None) -> EvaluationRun:
    from sqlalchemy import func
    runs = s.scalar(select(func.count()).select_from(EvaluationRun).where(EvaluationRun.initiative_id == ini.id))
    if runs >= settings.max_runs_per_initiative:
        raise Conflict(f"This initiative has {runs} saved evaluations, the maximum kept per initiative. "
                       "Duplicate it to continue evaluating.")
    ws = settings_svc.load(s, org)
    sc = find_scenario(ini, scenario_id)
    result = compute(ini, sc, ws)
    fin, score = result["financials"], result["score"]
    run = EvaluationRun(
        initiative_id=ini.id, scenario_id=sc.id, criteria_set_id=ws.criteria_set.id,
        engine_version=ENGINE_VERSION, run_at=svc.now(),  # app clock, same as edit timestamps
        weighted_score=_dec(score["total"]), npv=_dec(fin["npv"]), roi=_dec(fin["roi"], 4), irr=_dec(fin["irr"], 4),
        payback_years=_dec(fin["payback_years"]), average_risk_severity=_dec(result["risks"]["average_severity"]),
        inputs_snapshot={
            "initiative": {"name": ini.name, "department": ini.department.name if ini.department else None},
            "scores": {x.criterion.key: float(x.raw_score) for x in ini.scores},
            "assumptions": fin["inputs"],
            "risks": [{"category": r.category_key, "probability": r.probability, "impact": r.impact,
                       "status": r.status} for r in ini.risks],
            **result["settings"],
        },
        score_breakdown=score["contributions"],
        scenario_name=sc.name, horizon_years=fin["inputs"]["horizon_years"],
        implementation_cost=_dec(fin["inputs"]["implementation_cost"]), annual_benefit=_dec(fin["annual_gross_benefit"]),
        annual_operating_cost=_dec(fin["annual_operating_cost"]), total_net_benefit=_dec(fin["total_net_benefit"]),
        financials_complete=fin["complete"], max_risk_level=result["max_risk_level"], result_snapshot=result,
    )
    run.projections = [
        FinancialProjection(year=row["year"], live_fraction=_dec(row["live_fraction"], 4), benefits=_dec(row["benefits"]),
                            operating_costs=_dec(row["operating_costs"]), net_cash_flow=_dec(row["net_cash_flow"]),
                            cumulative_cash_flow=_dec(row["cumulative_cash_flow"]), present_value=_dec(row["present_value"]))
        for row in fin["projection"][: fin["inputs"]["horizon_years"]]
    ]
    rec = result["recommendation"]
    run.recommendation = RecommendationRow(status=rec["status"], base_status=rec["base_status"],
                                           reasons=rec["reasons"], overrides=rec["overrides"])
    s.add(run)
    s.flush()
    s.refresh(run)
    return run


def run_summary(run: EvaluationRun) -> dict:
    return {
        "run_id": str(run.id), "run_at": run.run_at.isoformat(), "engine_version": run.engine_version,
        "scenario_name": run.scenario_name, "score": float(run.weighted_score),
        "npv": None if run.npv is None else float(run.npv), "roi": None if run.roi is None else float(run.roi),
        "irr": None if run.irr is None else float(run.irr),
        "payback_years": None if run.payback_years is None else float(run.payback_years),
        "risk_level": run.max_risk_level, "financials_complete": run.financials_complete,
        "recommendation": run.recommendation.status if run.recommendation else None,
        "weights": run.inputs_snapshot.get("weights"),
    }


def run_detail(run: EvaluationRun) -> dict:
    return {**run_summary(run), "inputs_snapshot": run.inputs_snapshot, "result": run.result_snapshot}


def history(s: Session, ini: Initiative) -> list[dict]:
    runs = s.scalars(select(EvaluationRun).where(EvaluationRun.initiative_id == ini.id)
                     .order_by(EvaluationRun.run_at.desc()))
    return [run_summary(r) for r in runs]


def get_run(s: Session, org: Organization, run_id: str) -> EvaluationRun:
    run = s.get(EvaluationRun, svc._parse_id(run_id, "Evaluation"))
    if run is None:
        raise NotFound("Evaluation not found.")
    svc.get(s, org, run.initiative_id)      # ownership check
    return run
