"""Request models for persistent resources (initiatives, scenarios, settings)."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.engine.risk import RISK_CATEGORIES
from app.engine.scoring import CRITERIA_BY_KEY
from app.schemas.evaluation import FinancialInputsIn

Status = Literal["Draft", "Under review", "Approved", "Rejected", "On hold"]
Complexity = Literal["Low", "Medium", "High"]


class _Strict(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class FinancialAssumptionsIn(FinancialInputsIn):
    model_config = ConfigDict(extra="forbid")
    assumption_notes: Optional[str] = Field(None, max_length=2000)


class RiskRecordIn(_Strict):
    category: str
    probability: int = Field(..., ge=1, le=5)
    impact: int = Field(..., ge=1, le=5)
    status: Literal["open", "mitigating", "resolved"] = "open"
    mitigation_plan: Optional[str] = Field(None, max_length=2000)
    owner_name: Optional[str] = Field(None, max_length=120)

    @field_validator("category")
    @classmethod
    def known_category(cls, v: str) -> str:
        if v not in RISK_CATEGORIES:
            raise ValueError(f"Unknown risk category '{v}'.")
        return v


def _check_scores(v: dict[str, Optional[float]]) -> dict[str, Optional[float]]:
    for key, value in v.items():
        if key not in CRITERIA_BY_KEY:
            raise ValueError(f"Unknown criterion '{key}'.")
        if value is not None and not 1 <= value <= 10:
            raise ValueError(f"Score for '{key}' must be between 1 and 10.")
    return v


def _check_risks(v: Optional[list[RiskRecordIn]]) -> Optional[list[RiskRecordIn]]:
    if v is not None:
        cats = [r.category for r in v]
        if len(cats) != len(set(cats)):
            raise ValueError("Each risk category can appear only once per initiative.")
    return v


class InitiativeFields(_Strict):
    department: Optional[str] = Field(None, max_length=80)
    owner_name: Optional[str] = Field(None, max_length=120)
    existing_process: Optional[str] = Field(None, max_length=4000)
    expected_benefits: Optional[str] = Field(None, max_length=4000)
    technologies: Optional[list[str]] = Field(None, max_length=20)
    timeline_months: Optional[int] = Field(None, ge=1, le=120)
    data_availability: Optional[str] = Field(None, max_length=2000)
    technical_complexity: Optional[Complexity] = None
    regulatory_considerations: Optional[str] = Field(None, max_length=4000)

    @field_validator("technologies")
    @classmethod
    def clean_tech(cls, v: Optional[list[str]]) -> Optional[list[str]]:
        if v is None:
            return v
        cleaned = []
        for t in v:
            t = t.strip()
            if not t:
                continue
            if len(t) > 60:
                raise ValueError("Technology names must be 60 characters or fewer.")
            if t.lower() not in (c.lower() for c in cleaned):
                cleaned.append(t)
        return cleaned


class InitiativeCreate(InitiativeFields):
    name: str = Field(..., min_length=2, max_length=120)
    business_problem: str = Field(..., min_length=10, max_length=4000)
    proposed_solution: str = Field(..., min_length=10, max_length=4000)
    status: Status = "Draft"
    scores: dict[str, Optional[float]] = {}
    financials: Optional[FinancialAssumptionsIn] = None
    risks: list[RiskRecordIn] = []

    _scores = field_validator("scores")(_check_scores)
    _risks = field_validator("risks")(_check_risks)


class InitiativeUpdate(InitiativeFields):
    """Partial update. Omitted fields are unchanged.
    * scores: merged by key; a null value removes that score.
    * financials: replaces the base-case assumptions.
    * risks: replaces the whole risk list."""
    name: Optional[str] = Field(None, min_length=2, max_length=120)
    business_problem: Optional[str] = Field(None, min_length=10, max_length=4000)
    proposed_solution: Optional[str] = Field(None, min_length=10, max_length=4000)
    status: Optional[Status] = None
    scores: Optional[dict[str, Optional[float]]] = None
    financials: Optional[FinancialAssumptionsIn] = None
    risks: Optional[list[RiskRecordIn]] = None

    @field_validator("scores")
    @classmethod
    def _scores(cls, v):
        return v if v is None else _check_scores(v)

    _risks = field_validator("risks")(_check_risks)


class ScenarioIn(_Strict):
    name: str = Field(..., min_length=1, max_length=80)
    scenario_type: Literal["optimistic", "pessimistic", "custom"] = "custom"
    description: Optional[str] = Field(None, max_length=1000)
    assumptions: FinancialAssumptionsIn


class EvaluateIn(_Strict):
    scenario_id: Optional[str] = None


class FinancialPreviewIn(_Strict):
    scenario_id: Optional[str] = None
    horizon_years: Optional[int] = Field(None, ge=1, le=10)
    discount_rate: Optional[float] = Field(None, ge=0, lt=1)


class WeightsIn(_Strict):
    weights: dict[str, float]


class ThresholdsSettingsIn(_Strict):
    pursue: float = Field(..., ge=0, le=100)
    pilot: float = Field(..., ge=0, le=100)
    reassess: float = Field(..., ge=0, le=100)
    require_positive_npv_for_pursue: bool = True
    critical_risk_override: bool = True
