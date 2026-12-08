"""
Financial analysis engine for AIgraveyard.

Pure functions, no database or web dependencies, so every formula can be unit
tested and explained in isolation. See docs/05-financial-formulas.md for the
math written out in plain language.

Conventions
-----------
* Year 0 is the investment date. The implementation cost is a single outflow at t = 0.
* Years 1..N are full operating years. Benefits and operating costs both start at
  go-live, i.e. after `implementation_delay_months`. A year that is only partly
  live is pro-rated by the fraction of months that are live.
* Cash flows are discounted at the end of each year: PV_t = CF_t / (1 + r)^t.
* Metrics that are mathematically undefined (ROI with zero investment, IRR with
  no sign change, payback never reached) are returned as None together with a
  human-readable reason, never as 0 or infinity.
"""

from __future__ import annotations

from dataclasses import dataclass, field, asdict
from typing import Optional


# ---------------------------------------------------------------------------
# Inputs
# ---------------------------------------------------------------------------

@dataclass(frozen=True)
class FinancialInputs:
    implementation_cost: float                 # one-time, at t = 0
    monthly_operating_cost: float              # recurring, from go-live
    annual_savings: float                      # cost savings at full adoption (can be negative)
    annual_revenue_impact: float = 0.0         # incremental revenue at full adoption (can be negative)
    revenue_margin: Optional[float] = None     # contribution margin on revenue impact (0..1); REQUIRED if revenue impact != 0
    adoption_rate: float = 1.0                 # share of the expected benefit actually realised (0..1)
    productivity_multiplier: float = 1.0       # scenario lever applied to savings (e.g. 0.8 = 20% weaker)
    implementation_delay_months: int = 0       # months between t = 0 and go-live
    discount_rate: float = 0.10                # annual, as a decimal
    horizon_years: int = 5                     # analysis period (1..10)

    def validate(self) -> list[str]:
        """Return a list of validation errors (empty list = valid)."""
        errors: list[str] = []
        if self.implementation_cost < 0:
            errors.append("implementation_cost cannot be negative.")
        if self.monthly_operating_cost < 0:
            errors.append("monthly_operating_cost cannot be negative.")
        if self.revenue_margin is not None and not 0 <= self.revenue_margin <= 1:
            errors.append("revenue_margin must be between 0 and 1.")
        if not 0 <= self.adoption_rate <= 1:
            errors.append("adoption_rate must be between 0 and 1.")
        if not 0 <= self.productivity_multiplier <= 3:
            errors.append("productivity_multiplier must be between 0 and 3.")
        if not 0 <= self.implementation_delay_months <= 120:
            errors.append("implementation_delay_months must be between 0 and 120.")
        if not 0 <= self.discount_rate < 1:
            errors.append("discount_rate must be at least 0 and below 1 (e.g. 0.10 for 10%).")
        if not 1 <= self.horizon_years <= 10:
            errors.append("horizon_years must be between 1 and 10.")
        return errors


class FinancialInputError(ValueError):
    def __init__(self, errors: list[str]):
        super().__init__("; ".join(errors))
        self.errors = errors


# ---------------------------------------------------------------------------
# Outputs
# ---------------------------------------------------------------------------

@dataclass
class YearRow:
    year: int
    live_fraction: float
    benefits: float
    operating_costs: float
    net_cash_flow: float
    cumulative_cash_flow: float
    discount_factor: float
    present_value: float
    cumulative_present_value: float


@dataclass
class FinancialResult:
    inputs: dict
    annual_gross_benefit: float            # steady-state benefit per full live year
    annual_operating_cost: float           # steady-state opex per full live year
    annual_net_benefit: float              # steady-state benefit - opex
    total_net_benefit: float               # sum of net cash flows, years 1..N
    roi: Optional[float]                   # (total net benefit - investment) / investment
    npv: float
    irr: Optional[float]
    payback_years: Optional[float]         # simple (undiscounted)
    discounted_payback_years: Optional[float]
    break_even_annual_net_benefit: Optional[float]
    break_even_adoption_rate: Optional[float]
    cash_flows: list[float]                # [CF0, CF1, ..., CFN]
    projection: list[YearRow]
    checkpoints: dict                      # cumulative net position at years 3 and 5
    complete: bool = True                  # False when a required assumption is missing
    missing_assumptions: list[str] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        d = asdict(self)
        return d


# ---------------------------------------------------------------------------
# Building blocks (each is tested individually)
# ---------------------------------------------------------------------------

def live_fraction(year: int, delay_months: int) -> float:
    """Fraction of `year` (1-indexed) during which the solution is live."""
    end_month = year * 12
    live_months = min(max(end_month - delay_months, 0), 12)
    return live_months / 12


def npv(rate: float, cash_flows: list[float]) -> float:
    """Net present value with CF0 undiscounted and CF_t discounted t years."""
    return sum(cf / (1 + rate) ** t for t, cf in enumerate(cash_flows))


def _sign_changes(values: list[float]) -> int:
    signs = [v > 0 for v in values if abs(v) > 1e-9]
    return sum(1 for a, b in zip(signs, signs[1:]) if a != b)


def irr(cash_flows: list[float], tol: float = 1e-7, max_iter: int = 500) -> tuple[Optional[float], Optional[str]]:
    """
    Internal rate of return by bisection.

    Only reported for *conventional* cash flows (exactly one sign change),
    where a unique IRR is guaranteed. Otherwise returns (None, reason).
    """
    changes = _sign_changes(cash_flows)
    if changes == 0:
        return None, "IRR is undefined: cash flows never change sign (the project never pays back, or there is no investment)."
    if changes > 1:
        return None, "IRR is not reported: cash flows change sign more than once, so multiple IRRs may exist. Use NPV instead."

    lo, hi = -0.99, 10.0
    f_lo, f_hi = npv(lo, cash_flows), npv(hi, cash_flows)
    if f_lo * f_hi > 0:
        return None, "IRR is outside the searchable range (-99% to 1000%)."
    for _ in range(max_iter):
        mid = (lo + hi) / 2
        f_mid = npv(mid, cash_flows)
        if abs(f_mid) < tol or (hi - lo) / 2 < tol:
            return mid, None
        if f_lo * f_mid < 0:
            hi, f_hi = mid, f_mid
        else:
            lo, f_lo = mid, f_mid
    return (lo + hi) / 2, None


def payback_period(initial_outflow: float, net_flows: list[float]) -> Optional[float]:
    """
    Years until the cumulative position (starting at -initial_outflow) reaches zero,
    linearly interpolated within the year it happens. None if not reached.
    """
    if initial_outflow <= 0:
        return 0.0
    cumulative = -initial_outflow
    for t, flow in enumerate(net_flows, start=1):
        previous = cumulative
        cumulative += flow
        if cumulative >= 0 and flow > 0:
            return (t - 1) + (-previous / flow)
    return None


# ---------------------------------------------------------------------------
# Main entry point
# ---------------------------------------------------------------------------

def analyze(inputs: FinancialInputs) -> FinancialResult:
    errors = inputs.validate()
    if errors:
        raise FinancialInputError(errors)

    c0 = inputs.implementation_cost
    r = inputs.discount_rate
    n = inputs.horizon_years
    notes: list[str] = []

    # Revenue is not profit. If a revenue impact is entered without a contribution
    # margin, the revenue is EXCLUDED (counted as 0) and the evaluation is marked
    # incomplete, rather than silently assuming a 100% margin.
    missing: list[str] = []
    if inputs.annual_revenue_impact != 0 and inputs.revenue_margin is None:
        missing.append("revenue_margin")
        notes.append("Financial evaluation incomplete: a contribution margin is required to convert the "
                     "revenue impact into profit. Revenue is excluded from these figures until it is provided.")
        revenue_profit = 0.0
    else:
        revenue_profit = inputs.annual_revenue_impact * (inputs.revenue_margin or 0.0)

    gross_potential = inputs.annual_savings * inputs.productivity_multiplier + revenue_profit
    gross_benefit = inputs.adoption_rate * gross_potential
    opex = inputs.monthly_operating_cost * 12
    annual_net = gross_benefit - opex

    # Project out to at least 5 years so 3- and 5-year checkpoints always exist;
    # headline metrics use only the first `n` years.
    projection_years = max(n, 5)
    rows: list[YearRow] = []
    cumulative, cumulative_pv = -c0, -c0
    for t in range(1, projection_years + 1):
        frac = live_fraction(t, inputs.implementation_delay_months)
        benefits, costs = gross_benefit * frac, opex * frac
        net = benefits - costs
        df = 1 / (1 + r) ** t
        cumulative += net
        cumulative_pv += net * df
        rows.append(YearRow(t, frac, benefits, costs, net, cumulative, df, net * df, cumulative_pv))

    horizon_rows = rows[:n]
    net_flows = [row.net_cash_flow for row in horizon_rows]
    cash_flows = [-c0] + net_flows
    total_net = sum(net_flows)
    npv_value = npv(r, cash_flows)

    # ROI
    if c0 > 0:
        roi = (total_net - c0) / c0
    else:
        roi = None
        notes.append("ROI is undefined because the implementation cost is zero (division by zero). Judge the project on NPV and net benefit instead.")

    # IRR
    irr_value, irr_reason = irr(cash_flows)
    if irr_reason:
        notes.append(irr_reason)

    # Payback (simple and discounted)
    payback = payback_period(c0, net_flows)
    discounted_payback = payback_period(c0, [row.present_value for row in horizon_rows])
    if payback is None:
        notes.append(f"The investment is not paid back within the {n}-year horizon.")

    # Break-even analysis (solve NPV = 0 for a steady annual net benefit, and for adoption)
    k = sum(row.live_fraction * row.discount_factor for row in horizon_rows)  # live-weighted annuity factor
    if k > 0:
        break_even_net = c0 / k
        if gross_potential > 0:
            break_even_adoption = (c0 + opex * k) / (gross_potential * k)
            if break_even_adoption > 1:
                notes.append("Break-even is not achievable within the horizon even at 100% adoption.")
        else:
            break_even_adoption = None
            notes.append("Break-even adoption is undefined because the expected gross benefit is zero or negative.")
    else:
        break_even_net, break_even_adoption = None, None
        notes.append("The solution never goes live within the horizon, so no benefits are counted.")

    if annual_net <= 0:
        notes.append("Annual operating costs are equal to or higher than annual benefits, so the project loses money every year it runs.")

    return FinancialResult(
        inputs=asdict(inputs),
        annual_gross_benefit=gross_benefit,
        annual_operating_cost=opex,
        annual_net_benefit=annual_net,
        total_net_benefit=total_net,
        roi=roi,
        npv=npv_value,
        irr=irr_value,
        payback_years=payback,
        discounted_payback_years=discounted_payback,
        break_even_annual_net_benefit=break_even_net,
        break_even_adoption_rate=break_even_adoption,
        cash_flows=cash_flows,
        projection=rows,
        checkpoints={
            "year_3_cumulative_net": rows[2].cumulative_cash_flow,
            "year_5_cumulative_net": rows[4].cumulative_cash_flow,
        },
        complete=not missing,
        missing_assumptions=missing,
        notes=notes,
    )
