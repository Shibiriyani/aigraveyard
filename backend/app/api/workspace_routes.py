"""Persistent, workspace-scoped REST API. Every route below requires the X-Workspace-Token header."""

from typing import Literal, Optional

from fastapi import APIRouter, Query, Request, Response
from sqlalchemy import text

from app import security
from app.config import settings

from app.api.deps import SessionDep, WorkspaceDep
from app.engine import ENGINE_VERSION, finance
from app.engine.risk import RISK_CATEGORIES
from app.errors import Unprocessable
from app.schemas.initiatives import (EvaluateIn, FinancialPreviewIn, InitiativeCreate, InitiativeUpdate, ScenarioIn,
                                     ThresholdsSettingsIn, WeightsIn)
from app.services import evaluation as ev
from app.services import initiatives as svc
from app.services import portfolio, scenarios
from app.services import settings as settings_svc
from app.services import workspaces

demo = APIRouter(prefix="/api/demo", tags=["Demo workspace"])
health = APIRouter(tags=["Reference"])


@health.get("/health", summary="Liveness: the process is up")
def liveness():
    return {"status": "ok"}


@health.get("/health/ready", summary="Readiness: the database is reachable and migrated")
def readiness(session: SessionDep):
    version = session.execute(text("SELECT version_num FROM alembic_version")).scalar()
    return {"status": "ok", "database": "ok", "migration": version}
router = APIRouter(prefix="/api", tags=["Workspace"])


# ---- Demo session -------------------------------------------------------------------------

@demo.post("/session", status_code=201, summary="Start an isolated demo workspace")
def start_demo(request: Request, session: SessionDep):
    """Creates a private workspace pre-loaded with the eight fictional sample initiatives
    (already evaluated). Returns a token; send it as `X-Workspace-Token` on every request.
    Limited per client IP and globally per hour, with a cap on active demo workspaces."""
    security.enforce("demo-ip", security.client_ip(request), settings.demo_sessions_per_ip_per_hour, 3600,
                     "Too many demo sessions from this network. Try again later.")
    security.enforce("demo-global", "all", settings.demo_sessions_global_per_hour, 3600,
                     "The public demo is busy. Try again in a few minutes.")
    org, token = workspaces.create_demo(session)
    return {"token": token, **workspaces.describe(org)}


@demo.get("/session", summary="Validate the current workspace token")
def current_demo(org: WorkspaceDep):
    return workspaces.describe(org)


@demo.post("/reset", summary="Restore the demo workspace to its original sample data")
def reset_demo(session: SessionDep, org: WorkspaceDep):
    workspaces.reset(session, org)
    return {"reset": True, **workspaces.describe(org)}


# ---- Initiatives ------------------------------------------------------------------------------

def _detail(session, org, ini):
    ws = settings_svc.load(session, org)
    return svc.serialize(session, ini, ws.updated_at, ws.weights)


@router.get("/initiatives", summary="List initiatives (search, filter, sort, paginate)")
def list_initiatives(
    session: SessionDep, org: WorkspaceDep,
    q: Optional[str] = Query(None, max_length=100, description="Search name, problem, solution, department"),
    department: Optional[str] = None,
    recommendation: Optional[Literal["Pursue", "Pilot first", "Reassess", "Do not pursue", "Not evaluated"]] = None,
    status: Optional[str] = None,
    risk_level: Optional[Literal["None", "Low", "Medium", "High", "Critical"]] = None,
    archived: bool = False,
    sort: Literal["name", "department", "investment", "roi", "npv", "score", "risk", "recommendation",
                  "last_evaluated", "updated"] = "score",
    order: Literal["asc", "desc"] = "desc",
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
):
    from sqlalchemy import func, select
    stmt, _ = svc.list_query(org, q, department, recommendation, status, risk_level, archived, sort, order)
    total = session.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
    rows = session.execute(stmt.offset((page - 1) * page_size).limit(page_size)).all()
    ws = settings_svc.load(session, org)
    departments = sorted({d for d in session.scalars(
        select(svc.Department.name).where(svc.Department.organization_id == org.id))})
    return {"items": [svc.summary_row(r[0], r[1], r[2], r[3], r[4], ws.updated_at) for r in rows],
            "total": total, "page": page, "page_size": page_size, "departments": departments}


@router.post("/initiatives", status_code=201, summary="Create an initiative (draft or complete)")
def create_initiative(data: InitiativeCreate, session: SessionDep, org: WorkspaceDep):
    return _detail(session, org, svc.create(session, org, data))


@router.get("/initiatives/{initiative_id}", summary="Get one initiative with inputs and completeness")
def get_initiative(initiative_id: str, session: SessionDep, org: WorkspaceDep):
    return _detail(session, org, svc.get(session, org, initiative_id))


@router.patch("/initiatives/{initiative_id}", summary="Partially update an initiative")
def update_initiative(initiative_id: str, data: InitiativeUpdate, session: SessionDep, org: WorkspaceDep):
    ini = svc.get(session, org, initiative_id)
    return _detail(session, org, svc.update(session, org, ini, data))


@router.delete("/initiatives/{initiative_id}", status_code=204, summary="Permanently delete (including history)")
def delete_initiative(initiative_id: str, session: SessionDep, org: WorkspaceDep):
    svc.delete(session, svc.get(session, org, initiative_id))
    return Response(status_code=204)


@router.post("/initiatives/{initiative_id}/duplicate", status_code=201, summary="Duplicate (history not copied)")
def duplicate_initiative(initiative_id: str, session: SessionDep, org: WorkspaceDep):
    return _detail(session, org, svc.duplicate(session, org, svc.get(session, org, initiative_id)))


@router.post("/initiatives/{initiative_id}/archive", summary="Archive (soft delete; history kept)")
def archive_initiative(initiative_id: str, session: SessionDep, org: WorkspaceDep):
    return _detail(session, org, svc.set_archived(session, svc.get(session, org, initiative_id), True))


@router.post("/initiatives/{initiative_id}/unarchive", summary="Restore an archived initiative")
def unarchive_initiative(initiative_id: str, session: SessionDep, org: WorkspaceDep):
    return _detail(session, org, svc.set_archived(session, svc.get(session, org, initiative_id), False))


# ---- Evaluation -------------------------------------------------------------------------------------

@router.post("/initiatives/{initiative_id}/evaluate", status_code=201, summary="Run and save an evaluation")
def evaluate_initiative(initiative_id: str, session: SessionDep, org: WorkspaceDep, data: EvaluateIn = EvaluateIn()):
    """Computes score, financials, risks and recommendation with the tested engine and
    stores an immutable snapshot. Returns 422 listing anything missing."""
    ini = svc.get(session, org, initiative_id)
    if not (c := svc.completeness(ini, {}))["ready_to_evaluate"]:
        raise Unprocessable(*c["missing"])
    return ev.run_detail(ev.evaluate(session, org, ini, data.scenario_id))


@router.get("/initiatives/{initiative_id}/evaluations", summary="Evaluation history (newest first)")
def list_evaluations(initiative_id: str, session: SessionDep, org: WorkspaceDep):
    return {"items": ev.history(session, svc.get(session, org, initiative_id))}


@router.get("/evaluations/{run_id}", summary="One saved evaluation with full snapshot")
def get_evaluation(run_id: str, session: SessionDep, org: WorkspaceDep):
    return ev.run_detail(ev.get_run(session, org, run_id))


@router.post("/initiatives/{initiative_id}/financials/preview", summary="Live financial analysis (not saved)")
def preview_financials(initiative_id: str, data: FinancialPreviewIn, session: SessionDep, org: WorkspaceDep):
    """Used by the Financial Intelligence page to switch horizon (e.g. 3 vs 5 years) or
    discount rate without changing the stored assumptions."""
    ini = svc.get(session, org, initiative_id)
    sc = ev.find_scenario(ini, data.scenario_id)
    kwargs = sc.assumptions.as_engine_kwargs()
    kwargs.update({k: v for k, v in {"horizon_years": data.horizon_years,
                                     "discount_rate": data.discount_rate}.items() if v is not None})
    try:
        result = finance.analyze(finance.FinancialInputs(**kwargs))
    except finance.FinancialInputError as e:
        raise Unprocessable(*e.errors)
    return {"scenario": {"id": str(sc.id), "name": sc.name}, **result.to_dict()}


# ---- Scenarios --------------------------------------------------------------------------------------

@router.get("/initiatives/{initiative_id}/scenarios", summary="Scenarios with live results")
def list_scenarios(initiative_id: str, session: SessionDep, org: WorkspaceDep):
    return {"items": scenarios.list_with_results(session, org, svc.get(session, org, initiative_id))}


@router.post("/initiatives/{initiative_id}/scenarios", status_code=201, summary="Create a scenario")
def create_scenario(initiative_id: str, data: ScenarioIn, session: SessionDep, org: WorkspaceDep):
    ini = svc.get(session, org, initiative_id)
    sc = scenarios.create(session, ini, data)
    return {"id": str(sc.id), "name": sc.name}


@router.post("/initiatives/{initiative_id}/scenarios/presets", summary="Generate optimistic & pessimistic presets")
def generate_scenarios(initiative_id: str, session: SessionDep, org: WorkspaceDep):
    ini = svc.get(session, org, initiative_id)
    scenarios.generate_presets(session, ini)
    return {"items": scenarios.list_with_results(session, org, ini)}


@router.put("/initiatives/{initiative_id}/scenarios/{scenario_id}", summary="Update a scenario")
def update_scenario(initiative_id: str, scenario_id: str, data: ScenarioIn, session: SessionDep, org: WorkspaceDep):
    sc = scenarios.update(session, svc.get(session, org, initiative_id), scenario_id, data)
    return {"id": str(sc.id), "name": sc.name}


@router.delete("/initiatives/{initiative_id}/scenarios/{scenario_id}", status_code=204, summary="Delete a scenario")
def delete_scenario(initiative_id: str, scenario_id: str, session: SessionDep, org: WorkspaceDep):
    scenarios.delete(session, svc.get(session, org, initiative_id), scenario_id)
    return Response(status_code=204)


# ---- Portfolio --------------------------------------------------------------------------------------

@router.get("/portfolio/summary", summary="Dashboard aggregates (from latest base-case evaluations)")
def portfolio_summary(session: SessionDep, org: WorkspaceDep):
    return portfolio.summary(session, org)


@router.get("/portfolio/compare", summary="Side-by-side comparison of 2-6 initiatives")
def portfolio_compare(session: SessionDep, org: WorkspaceDep,
                      ids: str = Query(..., description="Comma-separated initiative ids")):
    return portfolio.compare(session, org, [i for i in ids.split(",") if i])


# ---- Settings ------------------------------------------------------------------------------------------

@router.get("/settings", summary="Evaluation framework settings")
def get_settings(session: SessionDep, org: WorkspaceDep):
    return settings_svc.serialize(session, org)


@router.put("/settings/weights", summary="Update criterion weights (must total 100)")
def put_weights(data: WeightsIn, session: SessionDep, org: WorkspaceDep):
    settings_svc.update_weights(session, org, data.weights)
    return settings_svc.serialize(session, org)


@router.put("/settings/thresholds", summary="Update recommendation thresholds and guardrails")
def put_thresholds(data: ThresholdsSettingsIn, session: SessionDep, org: WorkspaceDep):
    settings_svc.update_thresholds(session, org, **data.model_dump())
    return settings_svc.serialize(session, org)


@router.post("/settings/reset", summary="Reset weights and thresholds to defaults")
def reset_settings(session: SessionDep, org: WorkspaceDep):
    settings_svc.reset(session, org)
    return settings_svc.serialize(session, org)


# ---- Reference -----------------------------------------------------------------------------------------

@router.get("/methodology", tags=["Reference"], summary="Engine version and fixed methodology parameters")
def methodology():
    return {
        "engine_version": ENGINE_VERSION,
        "severity_bands": [{"level": "Low", "min": 1, "max": 4}, {"level": "Medium", "min": 5, "max": 9},
                           {"level": "High", "min": 10, "max": 14}, {"level": "Critical", "min": 15, "max": 25}],
        "risk_categories": [{"key": k, **v} for k, v in RISK_CATEGORIES.items()],
        "scenario_presets": scenarios.PRESETS,
    }
