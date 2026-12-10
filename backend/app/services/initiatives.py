"""Initiative inventory: create, read, update, duplicate, archive, delete, list."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Optional

from sqlalchemy import Select, and_, asc, case, desc, func, nulls_last, or_, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import Session, aliased

from app.db.models import (FINANCIAL_FIELDS, Department, EvaluationCriterion, EvaluationRun, EvaluationScore,
                           FinancialAssumptions, Initiative, InitiativeTechnology, Organization, RecommendationRow,
                           RiskAssessment, Scenario, Technology)
from app.engine.scoring import CRITERIA_BY_KEY
from app.config import settings
from app.errors import Conflict, NotFound
from app.schemas.initiatives import FinancialAssumptionsIn, InitiativeCreate, InitiativeUpdate, RiskRecordIn

BASE_SCENARIO_NAME = "Base case"


def now() -> datetime:
    return datetime.now(timezone.utc)


# --- helpers ----------------------------------------------------------------------

def _parse_id(value: str | uuid.UUID, what: str = "Initiative") -> uuid.UUID:
    try:
        return value if isinstance(value, uuid.UUID) else uuid.UUID(str(value))
    except ValueError:
        raise NotFound(f"{what} not found.")


def _department(s: Session, org: Organization, name: Optional[str]) -> Optional[Department]:
    if not name:
        return None
    dep = s.scalar(select(Department).where(Department.organization_id == org.id,
                                            func.lower(Department.name) == name.lower()))
    if dep is None:
        dep = Department(organization_id=org.id, name=name)
        s.add(dep)
        s.flush()
    return dep


def _technology(s: Session, name: str) -> Technology:
    tech = s.scalar(select(Technology).where(func.lower(Technology.name) == name.lower()))
    if tech is None:
        tech = Technology(name=name)
        s.add(tech)
        s.flush()
    return tech


def _criteria_ids(s: Session) -> dict[str, int]:
    return {c.key: c.id for c in s.scalars(select(EvaluationCriterion))}


def base_scenario(ini: Initiative) -> Optional[Scenario]:
    return next((sc for sc in ini.scenarios if sc.scenario_type == "base"), None)


def get(s: Session, org: Organization, initiative_id: str | uuid.UUID) -> Initiative:
    ini = s.get(Initiative, _parse_id(initiative_id))
    if ini is None or ini.organization_id != org.id:      # never reveal other workspaces' data
        raise NotFound("Initiative not found.")
    return ini


def _assumptions_from(fin: FinancialAssumptionsIn) -> dict[str, Any]:
    data = fin.model_dump()
    return {k: data[k] for k in (*FINANCIAL_FIELDS, "assumption_notes")}


# --- writes ---------------------------------------------------------------------

def set_scores(s: Session, ini: Initiative, scores: dict[str, Optional[float]]) -> None:
    ids = _criteria_ids(s)
    existing = {sc.criterion_id: sc for sc in ini.scores}
    for key, value in scores.items():
        cid = ids[key]
        if value is None:
            if cid in existing:
                ini.scores.remove(existing[cid])
        elif cid in existing:
            existing[cid].raw_score = Decimal(str(value))
            existing[cid].scored_at = now()
        else:
            ini.scores.append(EvaluationScore(criterion_id=cid, raw_score=Decimal(str(value))))


def set_base_financials(s: Session, ini: Initiative, fin: FinancialAssumptionsIn) -> None:
    sc = base_scenario(ini)
    if sc is None:
        sc = Scenario(name=BASE_SCENARIO_NAME, scenario_type="base", created_at=now(), updated_at=now(),
                      description="The organisation's best estimate.")
        ini.scenarios.append(sc)
    values = _assumptions_from(fin)
    if sc.assumptions is None:
        sc.assumptions = FinancialAssumptions(**values)
    else:
        for k, v in values.items():
            setattr(sc.assumptions, k, v)
        sc.assumptions.updated_at = now()
    sc.updated_at = now()


def set_risks(s: Session, ini: Initiative, risks: list[RiskRecordIn]) -> None:
    current = {r.category_key: r for r in ini.risks}
    wanted = {r.category for r in risks}
    for key, row in list(current.items()):
        if key not in wanted:
            ini.risks.remove(row)
    for r in risks:
        row = current.get(r.category)
        if row is None:
            ini.risks.append(RiskAssessment(category_key=r.category, probability=r.probability, impact=r.impact,
                                            status=r.status, mitigation_plan=r.mitigation_plan,
                                            owner_name=r.owner_name))
        else:
            row.probability, row.impact, row.status = r.probability, r.impact, r.status
            row.mitigation_plan, row.owner_name, row.updated_at = r.mitigation_plan, r.owner_name, now()


def _set_technologies(s: Session, ini: Initiative, names: list[str]) -> None:
    ini.technologies.clear()
    s.flush()
    for name in names:
        ini.technologies.append(InitiativeTechnology(technology=_technology(s, name)))


_SIMPLE = ("name", "owner_name", "business_problem", "proposed_solution", "existing_process", "expected_benefits",
           "timeline_months", "data_availability", "technical_complexity", "regulatory_considerations", "status")


def check_capacity(s: Session, org: Organization) -> None:
    n = s.scalar(select(func.count()).select_from(Initiative).where(Initiative.organization_id == org.id))
    if n >= settings.max_initiatives:
        raise Conflict(f"This workspace has reached its limit of {settings.max_initiatives} initiatives. "
                       "Delete some before adding more.")


def create(s: Session, org: Organization, data: InitiativeCreate, is_sample: bool = False) -> Initiative:
    check_capacity(s, org)
    ini = Initiative(organization_id=org.id, is_sample=is_sample, created_at=now(), updated_at=now(),
                     **{k: getattr(data, k) for k in _SIMPLE})
    dep = _department(s, org, data.department)
    ini.department_id = dep.id if dep else None
    s.add(ini)
    s.flush()
    _set_technologies(s, ini, data.technologies or [])
    set_scores(s, ini, data.scores)
    if data.financials is not None:
        set_base_financials(s, ini, data.financials)
    set_risks(s, ini, data.risks)
    s.flush()
    s.refresh(ini)
    return ini


def update(s: Session, org: Organization, ini: Initiative, data: InitiativeUpdate) -> Initiative:
    provided = data.model_fields_set
    for k in _SIMPLE:
        if k in provided and (getattr(data, k) is not None or k not in ("name", "business_problem",
                                                                          "proposed_solution", "status")):
            setattr(ini, k, getattr(data, k))
    if "department" in provided:
        dep = _department(s, org, data.department)
        ini.department_id = dep.id if dep else None
    if "technologies" in provided and data.technologies is not None:
        _set_technologies(s, ini, data.technologies)
    if data.scores is not None:
        set_scores(s, ini, data.scores)
    if data.financials is not None:
        set_base_financials(s, ini, data.financials)
    if data.risks is not None:
        set_risks(s, ini, data.risks)
    ini.updated_at = now()
    s.flush()
    s.refresh(ini)
    return ini


def duplicate(s: Session, org: Organization, ini: Initiative) -> Initiative:
    check_capacity(s, org)
    base_name = f"{ini.name} (copy)"
    name, n = base_name, 2
    taken = set(s.scalars(select(Initiative.name).where(Initiative.organization_id == org.id)))
    while name in taken:
        name, n = f"{base_name} {n}", n + 1
    copy = Initiative(organization_id=org.id, department_id=ini.department_id, is_sample=ini.is_sample,
                      **{k: getattr(ini, k) for k in _SIMPLE if k not in ("name", "status")},
                      name=name, status="Draft", created_at=now(), updated_at=now())
    s.add(copy)
    s.flush()
    for t in ini.technologies:
        copy.technologies.append(InitiativeTechnology(technology_id=t.technology_id))
    for sc in ini.scores:
        copy.scores.append(EvaluationScore(criterion_id=sc.criterion_id, raw_score=sc.raw_score, rationale=sc.rationale))
    for r in ini.risks:
        copy.risks.append(RiskAssessment(category_key=r.category_key, probability=r.probability, impact=r.impact,
                                         status=r.status, mitigation_plan=r.mitigation_plan, owner_name=r.owner_name))
    for sc in ini.scenarios:
        new = Scenario(name=sc.name, scenario_type=sc.scenario_type, description=sc.description,
                       created_at=sc.created_at, updated_at=now())
        if sc.assumptions:
            new.assumptions = FinancialAssumptions(**{k: getattr(sc.assumptions, k)
                                                      for k in (*FINANCIAL_FIELDS, "assumption_notes")})
        copy.scenarios.append(new)
    s.flush()
    s.refresh(copy)
    return copy                       # evaluation history is NOT copied: the copy has not been evaluated


def set_archived(s: Session, ini: Initiative, archived: bool) -> Initiative:
    ini.archived_at = now() if archived else None
    ini.updated_at = now()
    s.flush()
    return ini


def delete(s: Session, ini: Initiative) -> None:
    s.delete(ini)
    s.flush()


# --- reads ----------------------------------------------------------------------------

def latest_base_runs():
    """Subquery: the most recent BASE-case evaluation run for each initiative."""
    q = (select(EvaluationRun)
         .join(Scenario, Scenario.id == EvaluationRun.scenario_id)
         .where(Scenario.scenario_type == "base")
         .ext(distinct_on(EvaluationRun.initiative_id))
         .order_by(EvaluationRun.initiative_id, EvaluationRun.run_at.desc()))
    return aliased(EvaluationRun, q.subquery())


def latest_base_run(s: Session, ini: Initiative) -> Optional[EvaluationRun]:
    return s.scalar(select(EvaluationRun).join(Scenario, Scenario.id == EvaluationRun.scenario_id)
                    .where(EvaluationRun.initiative_id == ini.id, Scenario.scenario_type == "base")
                    .order_by(EvaluationRun.run_at.desc()).limit(1))


SORTS = {"name", "department", "investment", "roi", "npv", "score", "risk", "recommendation", "last_evaluated",
         "updated"}
RISK_RANK = {"None": 0, "Low": 1, "Medium": 2, "High": 3, "Critical": 4}
REC_RANK = {"Pursue": 4, "Pilot first": 3, "Reassess": 2, "Do not pursue": 1}


def list_query(org: Organization, q: Optional[str], department: Optional[str], recommendation_: Optional[str],
               status: Optional[str], risk_level: Optional[str], archived: bool, sort: str, order: str) -> tuple[Select, Any]:
    run = latest_base_runs()
    rec = aliased(RecommendationRow)
    base = aliased(Scenario)
    fa = aliased(FinancialAssumptions)
    stmt = (select(Initiative, run, rec.status.label("rec_status"), fa.implementation_cost.label("investment"),
                   Department.name.label("department_name"))
            .outerjoin(Department, Department.id == Initiative.department_id)
            .outerjoin(run, run.initiative_id == Initiative.id)
            .outerjoin(rec, rec.evaluation_run_id == run.id)
            .outerjoin(base, and_(base.initiative_id == Initiative.id, base.scenario_type == "base"))
            .outerjoin(fa, fa.scenario_id == base.id)
            .where(Initiative.organization_id == org.id))
    stmt = stmt.where(Initiative.archived_at.is_not(None) if archived else Initiative.archived_at.is_(None))
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Initiative.name.ilike(like), Initiative.business_problem.ilike(like),
                              Initiative.proposed_solution.ilike(like), Department.name.ilike(like)))
    if department:
        stmt = stmt.where(Department.name == department)
    if recommendation_:
        stmt = stmt.where(rec.status == recommendation_) if recommendation_ != "Not evaluated" else stmt.where(run.id.is_(None))
    if status:
        stmt = stmt.where(Initiative.status == status)
    if risk_level:
        stmt = stmt.where(run.max_risk_level == risk_level)

    risk_rank = case(*[(run.max_risk_level == k, v) for k, v in RISK_RANK.items()], else_=None)
    rec_rank = case(*[(rec.status == k, v) for k, v in REC_RANK.items()], else_=None)
    column = {"name": func.lower(Initiative.name), "department": func.lower(Department.name), "investment": fa.implementation_cost,
              "roi": run.roi, "npv": run.npv, "score": run.weighted_score, "risk": risk_rank, "recommendation": rec_rank,
              "last_evaluated": run.run_at, "updated": Initiative.updated_at}[sort if sort in SORTS else "score"]
    direction = asc if order == "asc" else desc
    return stmt.order_by(nulls_last(direction(column)), Initiative.name), run


def summary_row(ini: Initiative, run: Optional[EvaluationRun], rec_status: Optional[str], investment, department_name,
                settings_updated_at: datetime) -> dict:
    return {
        "id": str(ini.id),
        "name": ini.name,
        "department": department_name,
        "status": ini.status,
        "is_sample": ini.is_sample,
        "archived": ini.archived_at is not None,
        "investment": float(investment) if investment is not None else None,
        "evaluation": None if run is None else {
            "run_id": str(run.id),
            "run_at": run.run_at.isoformat(),
            "score": float(run.weighted_score),
            "roi": None if run.roi is None else float(run.roi),
            "npv": None if run.npv is None else float(run.npv),
            "irr": None if run.irr is None else float(run.irr),
            "payback_years": None if run.payback_years is None else float(run.payback_years),
            "risk_level": run.max_risk_level,
            "recommendation": rec_status,
            "financials_complete": run.financials_complete,
            "stale": is_stale(run, ini, settings_updated_at),
        },
        "updated_at": ini.updated_at.isoformat(),
    }


def is_stale(run: EvaluationRun, ini: Initiative, settings_updated_at: datetime) -> bool:
    """True when inputs or settings changed after the evaluation ran."""
    # Only the base case feeds the saved (dashboard) evaluation; what-if scenarios do not make it stale.
    base = base_scenario(ini)
    newest_input = max([ini.updated_at, settings_updated_at] + ([base.updated_at] if base else []))
    return run.run_at < newest_input


def completeness(ini: Initiative, weights: dict[str, float]) -> dict:
    scored = {sc.criterion.key for sc in ini.scores}
    missing_scores = [k for k in CRITERIA_BY_KEY if k not in scored]
    base = base_scenario(ini)
    missing = []
    if missing_scores:
        missing.append(f"Scores for: {', '.join(CRITERIA_BY_KEY[k].name for k in missing_scores)}")
    if base is None or base.assumptions is None:
        missing.append("Financial assumptions")
    elif base.assumptions.annual_revenue_impact and base.assumptions.revenue_margin is None:
        missing.append("Contribution margin for the revenue impact (evaluation will be marked incomplete)")
    return {"ready_to_evaluate": not missing_scores and base is not None and base.assumptions is not None,
            "missing": missing, "missing_scores": missing_scores}


def serialize(s: Session, ini: Initiative, settings_updated_at: datetime, weights: dict[str, float]) -> dict:
    base = base_scenario(ini)
    run = latest_base_run(s, ini)
    fin = None
    if base and base.assumptions:
        fin = base.assumptions.as_engine_kwargs()
        fin["assumption_notes"] = base.assumptions.assumption_notes
    return {
        "id": str(ini.id),
        "name": ini.name,
        "department": ini.department.name if ini.department else None,
        "owner_name": ini.owner_name,
        "business_problem": ini.business_problem,
        "proposed_solution": ini.proposed_solution,
        "existing_process": ini.existing_process,
        "expected_benefits": ini.expected_benefits,
        "technologies": sorted(t.technology.name for t in ini.technologies),
        "timeline_months": ini.timeline_months,
        "data_availability": ini.data_availability,
        "technical_complexity": ini.technical_complexity,
        "regulatory_considerations": ini.regulatory_considerations,
        "status": ini.status,
        "is_sample": ini.is_sample,
        "archived": ini.archived_at is not None,
        "created_at": ini.created_at.isoformat(),
        "updated_at": ini.updated_at.isoformat(),
        "scores": {sc.criterion.key: float(sc.raw_score) for sc in ini.scores},
        "financials": fin,
        "base_scenario_id": str(base.id) if base else None,
        "risks": [{"category": r.category_key, "probability": r.probability, "impact": r.impact,
                   "severity": r.probability * r.impact, "status": r.status,
                   "mitigation_plan": r.mitigation_plan, "owner_name": r.owner_name}
                  for r in sorted(ini.risks, key=lambda r: -r.probability * r.impact)],
        "completeness": completeness(ini, weights),
        "latest_evaluation": None if run is None else {
            "run_id": str(run.id), "run_at": run.run_at.isoformat(), "score": float(run.weighted_score),
            "recommendation": run.recommendation.status if run.recommendation else None,
            "stale": is_stale(run, ini, settings_updated_at),
        },
    }
