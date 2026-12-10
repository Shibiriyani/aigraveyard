"""
SQLAlchemy ORM models.

These mirror the tables created by the SQL migrations in `migrations/sql/`.
The migrations (not these classes) are the source of truth for constraints such as
CHECKs, partial unique indexes and the weights-total trigger. The models describe
columns and relationships so Python code can query them safely.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any, Optional

from sqlalchemy import (Boolean, Computed, DateTime, ForeignKey, Integer, Numeric, SmallInteger, Text,
                        func)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


def _uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)


def _now() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


# --- Tenancy -------------------------------------------------------------------

class Organization(Base):
    __tablename__ = "organizations"
    id: Mapped[uuid.UUID] = _uuid_pk()
    name: Mapped[str] = mapped_column(Text)
    industry: Mapped[Optional[str]] = mapped_column(Text)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=False)
    workspace_token_hash: Mapped[Optional[str]] = mapped_column(Text, unique=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    last_seen_at: Mapped[datetime] = _now()
    created_at: Mapped[datetime] = _now()


class Department(Base):
    __tablename__ = "departments"
    id: Mapped[uuid.UUID] = _uuid_pk()
    organization_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(Text)


# --- Initiatives -----------------------------------------------------------------

class Technology(Base):
    __tablename__ = "technologies"
    id: Mapped[uuid.UUID] = _uuid_pk()
    name: Mapped[str] = mapped_column(Text, unique=True)


class InitiativeTechnology(Base):
    __tablename__ = "initiative_technologies"
    initiative_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("initiatives.id", ondelete="CASCADE"), primary_key=True)
    technology_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("technologies.id"), primary_key=True)
    technology: Mapped[Technology] = relationship(lazy="joined")


class Initiative(Base):
    __tablename__ = "initiatives"
    id: Mapped[uuid.UUID] = _uuid_pk()
    organization_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"))
    department_id: Mapped[Optional[uuid.UUID]] = mapped_column(ForeignKey("departments.id", ondelete="SET NULL"))
    name: Mapped[str] = mapped_column(Text)
    business_problem: Mapped[str] = mapped_column(Text)
    proposed_solution: Mapped[str] = mapped_column(Text)
    existing_process: Mapped[Optional[str]] = mapped_column(Text)
    expected_benefits: Mapped[Optional[str]] = mapped_column(Text)
    timeline_months: Mapped[Optional[int]] = mapped_column(Integer)
    data_availability: Mapped[Optional[str]] = mapped_column(Text)
    technical_complexity: Mapped[Optional[str]] = mapped_column(Text)
    regulatory_considerations: Mapped[Optional[str]] = mapped_column(Text)
    owner_name: Mapped[Optional[str]] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, default="Draft")
    is_sample: Mapped[bool] = mapped_column(Boolean, default=False)
    archived_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _now()
    updated_at: Mapped[datetime] = _now()

    department: Mapped[Optional[Department]] = relationship(lazy="joined")
    technologies: Mapped[list[InitiativeTechnology]] = relationship(cascade="all, delete-orphan", lazy="selectin")
    scores: Mapped[list["EvaluationScore"]] = relationship(cascade="all, delete-orphan", lazy="selectin")
    scenarios: Mapped[list["Scenario"]] = relationship(cascade="all, delete-orphan", lazy="selectin",
                                                       order_by="Scenario.created_at")
    risks: Mapped[list["RiskAssessment"]] = relationship(cascade="all, delete-orphan", lazy="selectin")


# --- Scorecard -----------------------------------------------------------------------

class EvaluationCriterion(Base):
    __tablename__ = "evaluation_criteria"
    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    key: Mapped[str] = mapped_column(Text, unique=True)
    name: Mapped[str] = mapped_column(Text)
    direction: Mapped[str] = mapped_column(Text)
    rating_guide: Mapped[str] = mapped_column(Text)
    sort_order: Mapped[int] = mapped_column(SmallInteger)


class CriteriaSet(Base):
    __tablename__ = "criteria_sets"
    id: Mapped[uuid.UUID] = _uuid_pk()
    organization_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(Text)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = _now()
    updated_at: Mapped[datetime] = _now()
    weights: Mapped[list["CriteriaWeight"]] = relationship(cascade="all, delete-orphan", lazy="selectin")


class CriteriaWeight(Base):
    __tablename__ = "criteria_weights"
    criteria_set_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("criteria_sets.id", ondelete="CASCADE"), primary_key=True)
    criterion_id: Mapped[int] = mapped_column(ForeignKey("evaluation_criteria.id"), primary_key=True)
    weight: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    criterion: Mapped[EvaluationCriterion] = relationship(lazy="joined")


class EvaluationScore(Base):
    __tablename__ = "evaluation_scores"
    initiative_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("initiatives.id", ondelete="CASCADE"), primary_key=True)
    criterion_id: Mapped[int] = mapped_column(ForeignKey("evaluation_criteria.id"), primary_key=True)
    raw_score: Mapped[Decimal] = mapped_column(Numeric(4, 2))
    rationale: Mapped[Optional[str]] = mapped_column(Text)
    scored_at: Mapped[datetime] = _now()
    criterion: Mapped[EvaluationCriterion] = relationship(lazy="joined")


# --- Scenarios & financial assumptions -------------------------------------------------

class Scenario(Base):
    __tablename__ = "scenarios"
    id: Mapped[uuid.UUID] = _uuid_pk()
    initiative_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("initiatives.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(Text)
    scenario_type: Mapped[str] = mapped_column(Text)
    description: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime] = _now()
    updated_at: Mapped[datetime] = _now()
    assumptions: Mapped[Optional["FinancialAssumptions"]] = relationship(
        cascade="all, delete-orphan", lazy="joined", uselist=False)


FINANCIAL_FIELDS = ("implementation_cost", "monthly_operating_cost", "annual_savings", "annual_revenue_impact",
                    "revenue_margin", "adoption_rate", "productivity_multiplier", "implementation_delay_months",
                    "discount_rate", "horizon_years")


class FinancialAssumptions(Base):
    __tablename__ = "financial_assumptions"
    scenario_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("scenarios.id", ondelete="CASCADE"), primary_key=True)
    implementation_cost: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    monthly_operating_cost: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    annual_savings: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    annual_revenue_impact: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    revenue_margin: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 4))
    adoption_rate: Mapped[Decimal] = mapped_column(Numeric(5, 4), default=1)
    productivity_multiplier: Mapped[Decimal] = mapped_column(Numeric(5, 4), default=1)
    implementation_delay_months: Mapped[int] = mapped_column(Integer, default=0)
    discount_rate: Mapped[Decimal] = mapped_column(Numeric(5, 4), default=Decimal("0.10"))
    horizon_years: Mapped[int] = mapped_column(SmallInteger, default=5)
    assumption_notes: Mapped[Optional[str]] = mapped_column(Text)
    updated_at: Mapped[datetime] = _now()

    def as_engine_kwargs(self) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for f in FINANCIAL_FIELDS:
            v = getattr(self, f)
            out[f] = None if v is None else (int(v) if f in ("implementation_delay_months", "horizon_years") else float(v))
        return out


# --- Risk ---------------------------------------------------------------------------------

class RiskCategory(Base):
    __tablename__ = "risk_categories"
    key: Mapped[str] = mapped_column(Text, primary_key=True)
    name: Mapped[str] = mapped_column(Text)
    default_mitigation: Mapped[str] = mapped_column(Text)


class RiskAssessment(Base):
    __tablename__ = "risk_assessments"
    id: Mapped[uuid.UUID] = _uuid_pk()
    initiative_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("initiatives.id", ondelete="CASCADE"))
    category_key: Mapped[str] = mapped_column(ForeignKey("risk_categories.key"))
    probability: Mapped[int] = mapped_column(SmallInteger)
    impact: Mapped[int] = mapped_column(SmallInteger)
    # Generated by PostgreSQL (probability * impact); never written by the app.
    severity: Mapped[int] = mapped_column(SmallInteger, Computed("probability * impact", persisted=True))
    status: Mapped[str] = mapped_column(Text, default="open")
    mitigation_plan: Mapped[Optional[str]] = mapped_column(Text)
    owner_name: Mapped[Optional[str]] = mapped_column(Text)
    updated_at: Mapped[datetime] = _now()


# --- Settings ---------------------------------------------------------------------------------

class RecommendationSettings(Base):
    __tablename__ = "recommendation_settings"
    organization_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), primary_key=True)
    pursue_threshold: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=75)
    pilot_threshold: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=60)
    reassess_threshold: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=40)
    require_positive_npv_for_pursue: Mapped[bool] = mapped_column(Boolean, default=True)
    critical_risk_override: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = _now()


# --- Evaluation history -------------------------------------------------------------------------

class EvaluationRun(Base):
    __tablename__ = "evaluation_runs"
    id: Mapped[uuid.UUID] = _uuid_pk()
    initiative_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("initiatives.id", ondelete="CASCADE"))
    scenario_id: Mapped[Optional[uuid.UUID]] = mapped_column(ForeignKey("scenarios.id", ondelete="SET NULL"))
    criteria_set_id: Mapped[Optional[uuid.UUID]] = mapped_column(ForeignKey("criteria_sets.id", ondelete="SET NULL"))
    run_at: Mapped[datetime] = _now()
    engine_version: Mapped[str] = mapped_column(Text)
    weighted_score: Mapped[Decimal] = mapped_column(Numeric(6, 2))
    npv: Mapped[Optional[Decimal]] = mapped_column(Numeric(16, 2))
    roi: Mapped[Optional[Decimal]] = mapped_column(Numeric(14, 4))
    irr: Mapped[Optional[Decimal]] = mapped_column(Numeric(14, 4))
    payback_years: Mapped[Optional[Decimal]] = mapped_column(Numeric(6, 2))
    average_risk_severity: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2))
    inputs_snapshot: Mapped[dict] = mapped_column(JSONB)
    score_breakdown: Mapped[list] = mapped_column(JSONB)
    scenario_name: Mapped[Optional[str]] = mapped_column(Text)
    horizon_years: Mapped[Optional[int]] = mapped_column(SmallInteger)
    implementation_cost: Mapped[Optional[Decimal]] = mapped_column(Numeric(16, 2))
    annual_benefit: Mapped[Optional[Decimal]] = mapped_column(Numeric(16, 2))
    annual_operating_cost: Mapped[Optional[Decimal]] = mapped_column(Numeric(16, 2))
    total_net_benefit: Mapped[Optional[Decimal]] = mapped_column(Numeric(16, 2))
    financials_complete: Mapped[bool] = mapped_column(Boolean, default=True)
    max_risk_level: Mapped[Optional[str]] = mapped_column(Text)
    result_snapshot: Mapped[Optional[dict]] = mapped_column(JSONB)

    projections: Mapped[list["FinancialProjection"]] = relationship(
        cascade="all, delete-orphan", lazy="selectin", order_by="FinancialProjection.year")
    recommendation: Mapped[Optional["RecommendationRow"]] = relationship(
        cascade="all, delete-orphan", lazy="joined", uselist=False)


class FinancialProjection(Base):
    __tablename__ = "financial_projections"
    evaluation_run_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("evaluation_runs.id", ondelete="CASCADE"), primary_key=True)
    year: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    live_fraction: Mapped[Decimal] = mapped_column(Numeric(5, 4))
    benefits: Mapped[Decimal] = mapped_column(Numeric(16, 2))
    operating_costs: Mapped[Decimal] = mapped_column(Numeric(16, 2))
    net_cash_flow: Mapped[Decimal] = mapped_column(Numeric(16, 2))
    cumulative_cash_flow: Mapped[Decimal] = mapped_column(Numeric(16, 2))
    present_value: Mapped[Decimal] = mapped_column(Numeric(16, 2))


class RecommendationRow(Base):
    __tablename__ = "recommendations"
    id: Mapped[uuid.UUID] = _uuid_pk()
    evaluation_run_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("evaluation_runs.id", ondelete="CASCADE"), unique=True)
    status: Mapped[str] = mapped_column(Text)
    base_status: Mapped[str] = mapped_column(Text)
    reasons: Mapped[list] = mapped_column(JSONB)
    overrides: Mapped[list] = mapped_column(JSONB, default=list)
    created_at: Mapped[datetime] = _now()


class Report(Base):
    __tablename__ = "reports"
    id: Mapped[uuid.UUID] = _uuid_pk()
    organization_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"))
    initiative_id: Mapped[Optional[uuid.UUID]] = mapped_column(ForeignKey("initiatives.id", ondelete="CASCADE"))
    evaluation_run_id: Mapped[Optional[uuid.UUID]] = mapped_column(ForeignKey("evaluation_runs.id", ondelete="SET NULL"))
    format: Mapped[str] = mapped_column(Text)
    storage_path: Mapped[str] = mapped_column(Text)
    generated_at: Mapped[datetime] = _now()
