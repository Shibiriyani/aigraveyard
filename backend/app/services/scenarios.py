"""
Scenario management. Every initiative has one base case; optimistic, pessimistic
and custom scenarios are variations of it with their own financial assumptions.

Preset adjustments (applied to the base case by `generate_presets`):

| Lever                    | Optimistic        | Pessimistic          |
|--------------------------|-------------------|----------------------|
| Implementation cost      | -10%              | +25%                 |
| Annual savings & revenue | +20%              | -25%                 |
| Operating cost           | unchanged         | +15%                 |
| Adoption rate            | +10 pts (max 100%)| -15 pts (min 0%)     |
| Implementation delay     | unchanged         | +3 months            |

These are illustrative defaults for stress-testing, not forecasts; users can edit them.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy.orm import Session

from app.db.models import FINANCIAL_FIELDS, FinancialAssumptions, Initiative, Organization, Scenario
from app.config import settings
from app.errors import Conflict, NotFound, Unprocessable
from app.schemas.initiatives import ScenarioIn
from app.services import evaluation as ev
from app.services import initiatives as svc
from app.services import settings as settings_svc

PRESETS = {
    "optimistic": dict(cost=0.90, benefit=1.20, opex=1.00, adoption=+0.10, delay=0),
    "pessimistic": dict(cost=1.25, benefit=0.75, opex=1.15, adoption=-0.15, delay=3),
}


def _get(ini: Initiative, scenario_id: str) -> Scenario:
    sc = next((x for x in ini.scenarios if str(x.id) == str(scenario_id)), None)
    if sc is None:
        raise NotFound("Scenario not found.")
    return sc


def _check_name(ini: Initiative, name: str, exclude: Optional[Scenario] = None) -> None:
    if any(x.name.lower() == name.lower() and x is not exclude for x in ini.scenarios):
        raise Conflict(f"A scenario named '{name}' already exists for this initiative.")


def _check_capacity(ini: Initiative, adding: int = 1) -> None:
    if len(ini.scenarios) + adding > settings.max_scenarios:
        raise Conflict(f"An initiative can have at most {settings.max_scenarios} scenarios.")


def create(s: Session, ini: Initiative, data: ScenarioIn) -> Scenario:
    _check_capacity(ini)
    _check_name(ini, data.name)
    ts = datetime.now(timezone.utc)
    sc = Scenario(name=data.name, scenario_type=data.scenario_type, description=data.description,
                  created_at=ts, updated_at=ts,
                  assumptions=FinancialAssumptions(**svc._assumptions_from(data.assumptions)))
    ini.scenarios.append(sc)
    s.flush()
    return sc


def update(s: Session, ini: Initiative, scenario_id: str, data: ScenarioIn) -> Scenario:
    sc = _get(ini, scenario_id)
    if sc.scenario_type == "base":
        raise Unprocessable("Edit the base case through the initiative's financial assumptions.")
    _check_name(ini, data.name, exclude=sc)
    sc.name, sc.scenario_type, sc.description = data.name, data.scenario_type, data.description
    for k, v in svc._assumptions_from(data.assumptions).items():
        setattr(sc.assumptions, k, v)
    sc.updated_at = datetime.now(timezone.utc)
    s.flush()
    return sc


def delete(s: Session, ini: Initiative, scenario_id: str) -> None:
    sc = _get(ini, scenario_id)
    if sc.scenario_type == "base":
        raise Unprocessable("The base case cannot be deleted.")
    ini.scenarios.remove(sc)          # past evaluation runs keep their snapshot (scenario_id -> NULL)
    s.flush()


def generate_presets(s: Session, ini: Initiative) -> list[Scenario]:
    base = svc.base_scenario(ini)
    if base is None or base.assumptions is None:
        raise Unprocessable("Add base-case financial assumptions first.")
    b = base.assumptions
    out = []
    for kind, p in PRESETS.items():
        values = {k: getattr(b, k) for k in (*FINANCIAL_FIELDS, "assumption_notes")}
        values.update(
            implementation_cost=round(float(b.implementation_cost) * p["cost"], 2),
            annual_savings=round(float(b.annual_savings) * p["benefit"], 2),
            annual_revenue_impact=round(float(b.annual_revenue_impact) * p["benefit"], 2),
            monthly_operating_cost=round(float(b.monthly_operating_cost) * p["opex"], 2),
            adoption_rate=min(1.0, max(0.0, round(float(b.adoption_rate) + p["adoption"], 4))),
            implementation_delay_months=min(120, b.implementation_delay_months + p["delay"]),
            assumption_notes=f"Generated from the base case with the standard {kind} preset.",
        )
        existing = next((x for x in ini.scenarios if x.scenario_type == kind and x.name == kind.capitalize()), None)
        if existing is None:
            _check_capacity(ini)
            ts = datetime.now(timezone.utc)
            existing = Scenario(name=kind.capitalize(), scenario_type=kind, created_at=ts, updated_at=ts,
                                description=f"Standard {kind} preset applied to the base case.",
                                assumptions=FinancialAssumptions(**values))
            ini.scenarios.append(existing)
        else:
            for k, v in values.items():
                setattr(existing.assumptions, k, v)
            existing.updated_at = datetime.now(timezone.utc)
        out.append(existing)
    s.flush()
    return out


def list_with_results(s: Session, org: Organization, ini: Initiative) -> list[dict]:
    """Every scenario with live results, so users see how assumptions change the outcome."""
    ws = settings_svc.load(s, org)
    order = {"base": 0, "optimistic": 1, "pessimistic": 2, "custom": 3}
    out = []
    for sc in sorted(ini.scenarios, key=lambda x: (order[x.scenario_type], x.created_at)):
        item = {"id": str(sc.id), "name": sc.name, "scenario_type": sc.scenario_type, "description": sc.description,
                "assumptions": {**sc.assumptions.as_engine_kwargs(), "assumption_notes": sc.assumptions.assumption_notes}
                if sc.assumptions else None, "result": None, "error": None}
        try:
            r = ev.compute(ini, sc, ws)
            f = r["financials"]
            item["result"] = {"npv": f["npv"], "roi": f["roi"], "irr": f["irr"], "payback_years": f["payback_years"],
                              "annual_net_benefit": f["annual_net_benefit"], "complete": f["complete"],
                              "score": r["score"]["total"], "recommendation": r["recommendation"]["status"],
                              "notes": f["notes"]}
        except Unprocessable as e:
            item["error"] = e.messages
        out.append(item)
    return out
