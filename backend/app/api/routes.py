"""
Stateless evaluation endpoints (Phase 3, step 1).

These compute results from the request body only. Persistence (initiatives
stored in PostgreSQL, evaluation history) is added in the next step and will
call exactly the same engine functions.
"""

import json
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, HTTPException

from app.engine import finance, recommendation, risk, scoring
from app.schemas.evaluation import EvaluationRequest, FinancialInputsIn, ScoreRequest

router = APIRouter(prefix="/api", tags=["Stateless calculators"])

SEED_FILE = Path(__file__).resolve().parents[3] / "database" / "seed" / "sample_initiatives.json"


def _engine_errors(exc: ValueError):
    errors = getattr(exc, "errors", [str(exc)])
    raise HTTPException(status_code=422, detail=errors)


@router.get("/criteria")
def get_criteria():
    return [c.__dict__ for c in scoring.DEFAULT_CRITERIA]


@router.get("/risk-categories")
def get_risk_categories():
    return [{"key": k, **v} for k, v in risk.RISK_CATEGORIES.items()]


@router.post("/score")
def post_score(req: ScoreRequest):
    try:
        return scoring.score(req.scores, req.weights).to_dict()
    except scoring.ScoringError as e:
        _engine_errors(e)


@router.post("/financials")
def post_financials(req: FinancialInputsIn):
    try:
        return finance.analyze(finance.FinancialInputs(**req.model_dump())).to_dict()
    except finance.FinancialInputError as e:
        _engine_errors(e)


def evaluate(req: EvaluationRequest) -> dict:
    s = scoring.score(req.scores, req.weights)
    f = finance.analyze(finance.FinancialInputs(**req.financials.model_dump()))
    r = risk.assess([risk.RiskItem(**x.model_dump()) for x in req.risks])
    rec = recommendation.recommend(
        s.total, f, r,
        thresholds=recommendation.Thresholds(**req.thresholds.model_dump()),
        rules=recommendation.Rules(**req.rules.model_dump()),
    )
    return {"score": s.to_dict(), "financials": f.to_dict(), "risks": r.to_dict(), "recommendation": rec.to_dict()}


@router.post("/evaluate")
def post_evaluate(req: EvaluationRequest):
    try:
        return evaluate(req)
    except ValueError as e:
        _engine_errors(e)


@lru_cache
def _load_samples() -> dict:
    return json.loads(SEED_FILE.read_text())


@router.get("/samples")
def get_samples():
    """Fictional sample portfolio, evaluated with default weights and thresholds."""
    data = _load_samples()
    results = []
    for item in data["initiatives"]:
        req = EvaluationRequest(scores=item["scores"], financials=item["financials"], risks=item["risks"])
        ev = evaluate(req)
        results.append({
            "name": item["name"],
            "department": item["department"],
            "is_sample": True,
            "score": round(ev["score"]["total"], 1),
            "npv": round(ev["financials"]["npv"]),
            "roi": ev["financials"]["roi"],
            "payback_years": ev["financials"]["payback_years"],
            "recommendation": ev["recommendation"]["status"],
            "reasons": ev["recommendation"]["reasons"] + ev["recommendation"]["overrides"],
            "cash_flows": ev["financials"]["cash_flows"],
            # The fictional inputs, so a client can re-run them through POST /evaluate with changes ("what if").
            "inputs": {"scores": item["scores"], "financials": item["financials"], "risks": item["risks"]},
        })
    results.sort(key=lambda x: x["score"], reverse=True)
    return {"notice": data["_notice"], "organization": data["organization"], "initiatives": results}
