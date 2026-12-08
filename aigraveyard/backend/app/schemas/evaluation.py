"""
Request models for the API. Pydantic enforces types and ranges at the boundary so
bad input is rejected with a clear 422 before it reaches the engine. The engine
re-validates anyway, so it is safe to call directly from scripts and tests.
"""

from typing import Literal, Optional

from pydantic import BaseModel, Field


class FinancialInputsIn(BaseModel):
    implementation_cost: float = Field(..., ge=0, description="One-time cost at the start (USD).")
    monthly_operating_cost: float = Field(..., ge=0, description="Recurring cost per month after go-live.")
    annual_savings: float = Field(..., description="Annual cost savings at full adoption. May be negative.")
    annual_revenue_impact: float = Field(0, description="Annual incremental revenue at full adoption. May be negative.")
    revenue_margin: Optional[float] = Field(None, ge=0, le=1, description="Contribution margin on revenue impact. Required when annual_revenue_impact is not zero; otherwise the evaluation is marked incomplete.")
    adoption_rate: float = Field(1.0, ge=0, le=1)
    productivity_multiplier: float = Field(1.0, ge=0, le=3)
    implementation_delay_months: int = Field(0, ge=0, le=120)
    discount_rate: float = Field(0.10, ge=0, lt=1)
    horizon_years: int = Field(5, ge=1, le=10)


class RiskIn(BaseModel):
    category: str
    probability: int = Field(..., ge=1, le=5)
    impact: int = Field(..., ge=1, le=5)
    status: Literal["open", "mitigating", "resolved"] = "open"
    notes: str = Field("", max_length=1000)


class ThresholdsIn(BaseModel):
    pursue: float = Field(75, ge=0, le=100)
    pilot: float = Field(60, ge=0, le=100)
    reassess: float = Field(40, ge=0, le=100)


class RulesIn(BaseModel):
    require_positive_npv_for_pursue: bool = True
    critical_risk_override: bool = True


class ScoreRequest(BaseModel):
    scores: dict[str, float]
    weights: Optional[dict[str, float]] = None


class EvaluationRequest(BaseModel):
    scores: dict[str, float]
    weights: Optional[dict[str, float]] = None
    financials: FinancialInputsIn
    risks: list[RiskIn] = []
    thresholds: ThresholdsIn = ThresholdsIn()
    rules: RulesIn = RulesIn()
