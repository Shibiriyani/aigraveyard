"""Evaluation framework settings per workspace: weights, thresholds, guardrails."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.db.models import CriteriaSet, CriteriaWeight, EvaluationCriterion, Organization, RecommendationSettings
from app.engine import recommendation, scoring
from app.errors import Unprocessable


@dataclass
class WorkspaceSettings:
    criteria_set: CriteriaSet
    weights: dict[str, float]
    thresholds: recommendation.Thresholds
    rules: recommendation.Rules
    updated_at: datetime          # latest change to any setting (used for staleness)


def _criteria(s: Session) -> list[EvaluationCriterion]:
    return list(s.scalars(select(EvaluationCriterion).order_by(EvaluationCriterion.sort_order)))


def initialise(s: Session, org: Organization) -> None:
    """Create the default criteria set and recommendation settings for a new workspace."""
    ts = datetime.now(timezone.utc)
    cs = CriteriaSet(organization_id=org.id, name="Default", is_default=True, created_at=ts, updated_at=ts)
    defaults = scoring.default_weights()
    cs.weights = [CriteriaWeight(criterion_id=c.id, weight=Decimal(str(defaults[c.key]))) for c in _criteria(s)]
    s.add(cs)
    s.add(RecommendationSettings(organization_id=org.id, updated_at=ts))
    s.flush()


def load(s: Session, org: Organization) -> WorkspaceSettings:
    cs = s.scalar(select(CriteriaSet).where(CriteriaSet.organization_id == org.id, CriteriaSet.is_default))
    rs = s.get(RecommendationSettings, org.id)
    if cs is None or rs is None:
        initialise(s, org)
        return load(s, org)
    weights = {w.criterion.key: float(w.weight) for w in cs.weights}
    return WorkspaceSettings(
        criteria_set=cs,
        weights=weights,
        thresholds=recommendation.Thresholds(float(rs.pursue_threshold), float(rs.pilot_threshold),
                                             float(rs.reassess_threshold)),
        rules=recommendation.Rules(rs.require_positive_npv_for_pursue, rs.critical_risk_override),
        updated_at=max(cs.updated_at, rs.updated_at),
    )


def serialize(s: Session, org: Organization) -> dict:
    ws = load(s, org)
    defaults = scoring.default_weights()
    return {
        "criteria": [
            {"key": c.key, "name": c.name, "direction": c.direction, "rating_guide": c.rating_guide,
             "weight": ws.weights.get(c.key, 0.0), "default_weight": defaults[c.key],
             "enabled": ws.weights.get(c.key, 0.0) > 0}
            for c in _criteria(s)
        ],
        "thresholds": {"pursue": ws.thresholds.pursue, "pilot": ws.thresholds.pilot, "reassess": ws.thresholds.reassess},
        "rules": {"require_positive_npv_for_pursue": ws.rules.require_positive_npv_for_pursue,
                  "critical_risk_override": ws.rules.critical_risk_override},
        "defaults": {"weights": defaults, "thresholds": {"pursue": 75, "pilot": 60, "reassess": 40}},
        "updated_at": ws.updated_at.isoformat(),
    }


def update_weights(s: Session, org: Organization, weights: dict[str, float]) -> None:
    if errors := scoring.validate_weights(weights):
        raise Unprocessable(*errors)
    ws = load(s, org)
    for w in ws.criteria_set.weights:
        w.weight = Decimal(str(round(weights[w.criterion.key], 2)))
    ws.criteria_set.updated_at = datetime.now(timezone.utc)
    s.flush()
    # The weights-total trigger is DEFERRED to commit; force it now so a violation
    # is reported as a clean API error instead of failing after the response.
    s.execute(text("SET CONSTRAINTS ALL IMMEDIATE"))


def update_thresholds(s: Session, org: Organization, pursue: float, pilot: float, reassess: float,
                      require_positive_npv_for_pursue: bool, critical_risk_override: bool) -> None:
    if errors := recommendation.Thresholds(pursue, pilot, reassess).validate():
        raise Unprocessable(*errors)
    load(s, org)
    rs = s.get(RecommendationSettings, org.id)
    rs.pursue_threshold, rs.pilot_threshold, rs.reassess_threshold = (Decimal(str(pursue)), Decimal(str(pilot)),
                                                                      Decimal(str(reassess)))
    rs.require_positive_npv_for_pursue = require_positive_npv_for_pursue
    rs.critical_risk_override = critical_risk_override
    rs.updated_at = datetime.now(timezone.utc)
    s.flush()


def reset(s: Session, org: Organization) -> None:
    update_weights(s, org, scoring.default_weights())
    update_thresholds(s, org, 75, 60, 40, True, True)
