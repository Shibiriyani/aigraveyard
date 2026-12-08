"""Portfolio aggregation for the dashboard and comparison workspace.

All figures come from each active initiative's LATEST BASE-CASE evaluation run, so
the dashboard always agrees with what the evaluation pages show.

Portfolio ROI is computed from totals, not by averaging percentages:

    portfolio ROI = (sum of total net benefits - sum of investments) / sum of investments

Averaging ROI percentages would let a tiny project with a huge ROI dominate a large
project with a modest ROI.
"""

from __future__ import annotations

from collections import defaultdict
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session, aliased

from app.db.models import Department, Initiative, Organization, RecommendationRow
from app.errors import Unprocessable
from app.services import initiatives as svc
from app.services import settings as settings_svc

STATUSES = ["Pursue", "Pilot first", "Reassess", "Do not pursue"]


def _f(x) -> Optional[float]:
    return None if x is None else float(x)


def _rows(s: Session, org: Organization, ids: Optional[list[str]] = None):
    run = svc.latest_base_runs()
    rec = aliased(RecommendationRow)
    stmt = (select(Initiative, run, rec.status, Department.name)
            .outerjoin(Department, Department.id == Initiative.department_id)
            .outerjoin(run, run.initiative_id == Initiative.id)
            .outerjoin(rec, rec.evaluation_run_id == run.id)
            .where(Initiative.organization_id == org.id))
    if ids is None:
        stmt = stmt.where(Initiative.archived_at.is_(None))
    else:
        stmt = stmt.where(Initiative.id.in_([svc._parse_id(i) for i in ids]))
    return s.execute(stmt).all()


def _criterion(run, key: str) -> Optional[dict]:
    return next((c for c in run.score_breakdown if c["key"] == key), None)


def _horizon_totals(run) -> dict:
    """Benefits and full costs (investment + operating costs) over the run's own horizon."""
    proj = ((run.result_snapshot or {}).get("financials") or {}).get("projection") or []
    rows = proj[: run.horizon_years or len(proj)]
    benefits = sum(x["benefits"] for x in rows)
    costs = float(run.implementation_cost or 0) + sum(x["operating_costs"] for x in rows)
    return {"horizon_benefits": benefits, "horizon_costs": costs}


def summary(s: Session, org: Organization) -> dict:
    ws = settings_svc.load(s, org)
    rows = _rows(s, org)
    evaluated = [(ini, run, rec, dep) for ini, run, rec, dep in rows if run is not None]

    inv = sum(float(r.implementation_cost or 0) for _, r, _, _ in evaluated)
    net = sum(float(r.total_net_benefit or 0) for _, r, _, _ in evaluated)
    horizons = sorted({r.horizon_years for _, r, _, _ in evaluated if r.horizon_years})
    dist = {k: 0 for k in STATUSES}
    for _, _, rec, _ in evaluated:
        if rec:
            dist[rec] += 1
    by_dept: dict[str, float] = defaultdict(float)
    for _, r, _, dep in evaluated:
        by_dept[dep or "Unassigned"] += float(r.implementation_cost or 0)

    def point(ini, r, rec, dep):
        bi, tf = _criterion(r, "business_impact"), _criterion(r, "technical_feasibility")
        return {"id": str(ini.id), "name": ini.name, "department": dep, "score": float(r.weighted_score),
                "business_impact": bi["favourable_score"] if bi else None,
                "technical_feasibility": tf["favourable_score"] if tf else None,
                "investment": _f(r.implementation_cost), "recommendation": rec, "risk_level": r.max_risk_level}

    ranked = sorted(evaluated, key=lambda x: -float(x[1].weighted_score))
    return {
        "total_initiatives": len(rows),
        "evaluated_initiatives": len(evaluated),
        "not_evaluated": len(rows) - len(evaluated),
        "stale_evaluations": sum(1 for ini, r, _, _ in evaluated if svc.is_stale(r, ini, ws.updated_at)),
        "incomplete_financials": sum(1 for _, r, _, _ in evaluated if not r.financials_complete),
        "total_investment": inv,
        "annual_benefit": sum(float(r.annual_benefit or 0) for _, r, _, _ in evaluated),
        "annual_operating_cost": sum(float(r.annual_operating_cost or 0) for _, r, _, _ in evaluated),
        "total_net_benefit": net,
        "portfolio_roi": (net - inv) / inv if inv > 0 else None,
        "portfolio_roi_note": None if inv > 0 else "Undefined: no evaluated initiative has an implementation cost.",
        "portfolio_npv": sum(float(r.npv or 0) for _, r, _, _ in evaluated),
        "horizons_years": horizons,
        "average_score": (sum(float(r.weighted_score) for _, r, _, _ in evaluated) / len(evaluated)) if evaluated else None,
        "high_risk": [{"id": str(ini.id), "name": ini.name, "risk_level": r.max_risk_level}
                      for ini, r, _, _ in evaluated if r.max_risk_level in ("High", "Critical")],
        "recommendation_distribution": [{"status": k, "count": v} for k, v in dist.items()],
        "top_ranked": [point(*x) | {"npv": _f(x[1].npv), "roi": _f(x[1].roi)} for x in ranked[:5]],
        "investment_by_department": sorted([{"department": k, "investment": v} for k, v in by_dept.items()],
                                           key=lambda x: -x["investment"]),
        "benefits_vs_costs": [{"id": str(ini.id), "name": ini.name, "investment": _f(r.implementation_cost),
                               "annual_benefit": _f(r.annual_benefit), "annual_operating_cost": _f(r.annual_operating_cost),
                               "total_net_benefit": _f(r.total_net_benefit), "horizon_years": r.horizon_years,
                               **_horizon_totals(r)} for ini, r, _, _ in ranked],
        "matrix": [point(*x) for x in ranked],
    }


def compare(s: Session, org: Organization, ids: list[str]) -> dict:
    if not 2 <= len(ids) <= 6:
        raise Unprocessable("Select between 2 and 6 initiatives to compare.")
    ws = settings_svc.load(s, org)
    rows = _rows(s, org, ids)
    if len(rows) != len(set(ids)):
        raise Unprocessable("One or more initiatives were not found in this workspace.")
    order = {i: n for n, i in enumerate(ids)}
    items = []
    for ini, r, rec, dep in sorted(rows, key=lambda x: order.get(str(x[0].id), 99)):
        item = {"id": str(ini.id), "name": ini.name, "department": dep, "archived": ini.archived_at is not None,
                "evaluated": r is not None}
        if r is not None:
            res = r.result_snapshot or {}
            fin = res.get("financials", {})
            item.update({
                "run_at": r.run_at.isoformat(), "stale": svc.is_stale(r, ini, ws.updated_at),
                "score": float(r.weighted_score), "recommendation": rec,
                "investment": _f(r.implementation_cost), "annual_benefit": _f(r.annual_benefit),
                "annual_operating_cost": _f(r.annual_operating_cost), "npv": _f(r.npv), "roi": _f(r.roi),
                "irr": _f(r.irr), "payback_years": _f(r.payback_years),
                "financials_complete": r.financials_complete, "horizon_years": r.horizon_years,
                "risk_level": r.max_risk_level, "average_risk_severity": _f(r.average_risk_severity),
                "high_priority_risks": res.get("risks", {}).get("high_priority", []),
                "criteria": [{"key": c["key"], "name": c["name"], "favourable_score": c["favourable_score"],
                              "points": c["points"], "weight": c["weight"]} for c in r.score_breakdown],
                "overrides": res.get("recommendation", {}).get("overrides", []),
                "notes": fin.get("notes", []),
            })
        items.append(item)
    return {"items": items}
