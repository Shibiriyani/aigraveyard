"""
Recommendation engine: turns score + financials + risks into an explainable decision.

Step 1  Base recommendation from the weighted score and configurable thresholds:
            score >= pursue           -> Pursue
            score >= pilot            -> Pilot first
            score >= reassess         -> Reassess
            otherwise                 -> Do not pursue

Step 2  Guardrails (each can only DOWNGRADE, never upgrade, and each is switchable):
          a. Negative NPV: a project that destroys value at the chosen discount
             rate cannot be "Pursue"; it is capped at "Pilot first".
          c. Incomplete financials (e.g. revenue impact without a contribution
             margin): capped at "Reassess" until the assumption is supplied.
          b. Unresolved critical risk: capped at "Reassess" until the risk is
             mitigated or resolved, however good the score or financials are.

Every step appends a plain-language reason, so the UI can show exactly why the
recommendation was produced.
"""

from __future__ import annotations

from dataclasses import dataclass, asdict, field
from typing import Optional

from .finance import FinancialResult
from .risk import RiskSummary

PURSUE, PILOT, REASSESS, DO_NOT = "Pursue", "Pilot first", "Reassess", "Do not pursue"
ORDER = [DO_NOT, REASSESS, PILOT, PURSUE]   # worst -> best


@dataclass(frozen=True)
class Thresholds:
    pursue: float = 75
    pilot: float = 60
    reassess: float = 40

    def validate(self) -> list[str]:
        errors = []
        if not 0 <= self.reassess < self.pilot < self.pursue <= 100:
            errors.append("Thresholds must satisfy 0 <= reassess < pilot < pursue <= 100.")
        return errors


@dataclass(frozen=True)
class Rules:
    require_positive_npv_for_pursue: bool = True
    critical_risk_override: bool = True


@dataclass
class Recommendation:
    status: str
    base_status: str
    score: float
    reasons: list[str] = field(default_factory=list)
    overrides: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return asdict(self)


def _cap(current: str, ceiling: str) -> str:
    return current if ORDER.index(current) <= ORDER.index(ceiling) else ceiling


def recommend(score: float,
              financials: Optional[FinancialResult] = None,
              risks: Optional[RiskSummary] = None,
              thresholds: Thresholds = Thresholds(),
              rules: Rules = Rules()) -> Recommendation:
    if errors := thresholds.validate():
        raise ValueError("; ".join(errors))

    if score >= thresholds.pursue:
        base = PURSUE
    elif score >= thresholds.pilot:
        base = PILOT
    elif score >= thresholds.reassess:
        base = REASSESS
    else:
        base = DO_NOT

    reasons = [f"Weighted score {score:.1f}/100 falls in the '{base}' band "
               f"(Pursue ≥ {thresholds.pursue:g}, Pilot first ≥ {thresholds.pilot:g}, "
               f"Reassess ≥ {thresholds.reassess:g})."]
    overrides: list[str] = []
    status = base

    if financials is not None:
        rate = financials.inputs["discount_rate"]
        years = financials.inputs["horizon_years"]
        if not financials.complete:
            missing = ", ".join(financials.missing_assumptions)
            reasons.append(f"Financial evaluation is incomplete (missing: {missing}); figures exclude the affected benefit.")
            if ORDER.index(status) > ORDER.index(REASSESS):
                status = _cap(status, REASSESS)
                overrides.append(f"Capped at 'Reassess' until the missing financial assumption is provided ({missing}).")
        if financials.npv < 0:
            reasons.append(f"NPV is negative ({financials.npv:,.0f}) at a {rate:.0%} discount rate over {years} years.")
            if rules.require_positive_npv_for_pursue and status == PURSUE:
                status = _cap(status, PILOT)
                overrides.append("Downgraded to 'Pilot first': a project with negative NPV cannot be recommended for full investment.")
        else:
            reasons.append(f"NPV is positive ({financials.npv:,.0f}) at a {rate:.0%} discount rate over {years} years.")
    else:
        reasons.append("No financial analysis supplied; recommendation is based on the scorecard only.")

    if risks is not None:
        if risks.has_unresolved_critical:
            names = ", ".join(risks.unresolved_critical)
            reasons.append(f"Unresolved critical risk(s): {names}.")
            if rules.critical_risk_override and ORDER.index(status) > ORDER.index(REASSESS):
                status = _cap(status, REASSESS)
                overrides.append(f"Downgraded to 'Reassess' until these critical risks are mitigated: {names}.")
        elif risks.high_priority:
            reasons.append(f"High-priority risks to manage: {', '.join(risks.high_priority)}.")
        else:
            reasons.append("No unresolved high or critical risks.")

    return Recommendation(status=status, base_status=base, score=score, reasons=reasons, overrides=overrides)
