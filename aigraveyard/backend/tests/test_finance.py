import pytest

from app.engine.finance import (FinancialInputs, FinancialInputError, analyze, irr, live_fraction,
                                npv, payback_period)


def simple(**overrides):
    """C0 = 100, net benefit 50 per year from day one, 10% rate, 3 years."""
    base = dict(implementation_cost=100, monthly_operating_cost=0, annual_savings=50,
                discount_rate=0.10, horizon_years=3)
    base.update(overrides)
    return FinancialInputs(**base)


# --- Hand-checked textbook case -------------------------------------------

def test_npv_matches_hand_calculation():
    # -100 + 50/1.1 + 50/1.21 + 50/1.331 = 24.3426...
    assert npv(0.10, [-100, 50, 50, 50]) == pytest.approx(24.3426, abs=1e-4)


def test_irr_matches_known_value_and_zeroes_npv():
    rate, reason = irr([-100, 50, 50, 50])
    assert reason is None
    assert rate == pytest.approx(0.23375, abs=1e-4)
    assert npv(rate, [-100, 50, 50, 50]) == pytest.approx(0, abs=1e-4)


def test_full_analysis_simple_case():
    r = analyze(simple())
    assert r.cash_flows == [-100, 50, 50, 50]
    assert r.roi == pytest.approx(0.5)            # (150 - 100) / 100
    assert r.npv == pytest.approx(24.3426, abs=1e-4)
    assert r.payback_years == pytest.approx(2.0)
    assert r.annual_net_benefit == 50
    # Break-even steady net benefit makes NPV exactly zero
    be = r.break_even_annual_net_benefit
    assert npv(0.10, [-100, be, be, be]) == pytest.approx(0, abs=1e-6)


def test_payback_is_interpolated_within_year():
    # cumulative: -100, -40, +20 -> payback = 1 + 40/60
    assert payback_period(100, [60, 60]) == pytest.approx(1 + 40 / 60)


# --- Opex, adoption, revenue margin -----------------------------------------

def test_operating_costs_and_adoption_reduce_benefit():
    r = analyze(simple(monthly_operating_cost=1, adoption_rate=0.8))
    assert r.annual_gross_benefit == pytest.approx(40)
    assert r.annual_operating_cost == 12
    assert r.annual_net_benefit == pytest.approx(28)


def test_revenue_margin_converts_revenue_to_profit():
    r = analyze(simple(annual_savings=0, annual_revenue_impact=200, revenue_margin=0.25))
    assert r.annual_gross_benefit == pytest.approx(50)


def test_revenue_without_margin_is_excluded_and_marked_incomplete():
    r = analyze(simple(annual_savings=50, annual_revenue_impact=1000))
    assert r.complete is False
    assert r.missing_assumptions == ["revenue_margin"]
    assert r.annual_gross_benefit == pytest.approx(50)      # revenue NOT counted as profit
    assert any("incomplete" in n for n in r.notes)


def test_no_revenue_needs_no_margin():
    r = analyze(simple())
    assert r.complete is True and r.missing_assumptions == []


def test_zero_margin_is_a_valid_explicit_assumption():
    r = analyze(simple(annual_revenue_impact=1000, revenue_margin=0))
    assert r.complete is True
    assert r.annual_gross_benefit == pytest.approx(50)


# --- Implementation delay --------------------------------------------------

def test_live_fraction():
    assert live_fraction(1, 0) == 1
    assert live_fraction(1, 6) == 0.5
    assert live_fraction(1, 12) == 0
    assert live_fraction(2, 18) == 0.5
    assert live_fraction(3, 18) == 1


def test_delay_prorates_first_year_and_lowers_npv():
    on_time, delayed = analyze(simple()), analyze(simple(implementation_delay_months=6))
    assert delayed.cash_flows[1] == pytest.approx(25)
    assert delayed.npv < on_time.npv


def test_delay_beyond_horizon_counts_no_benefits():
    r = analyze(simple(implementation_delay_months=48))
    assert r.total_net_benefit == 0
    assert r.break_even_annual_net_benefit is None
    assert any("never goes live" in n for n in r.notes)


# --- Edge cases the brief calls out -----------------------------------------

def test_zero_implementation_cost_roi_undefined_not_infinite():
    r = analyze(simple(implementation_cost=0))
    assert r.roi is None
    assert r.payback_years == 0
    assert r.irr is None                       # no outflow -> no sign change
    assert any("ROI is undefined" in n for n in r.notes)


def test_negative_returns_project():
    r = analyze(simple(annual_savings=5, monthly_operating_cost=2))   # 5 - 24 = -19 per year
    assert r.annual_net_benefit < 0
    assert r.npv < 0
    assert r.roi < -1                          # loses more than the investment
    assert r.payback_years is None
    assert r.irr is None
    assert any("loses money every year" in n for n in r.notes)


def test_break_even_adoption_reported_when_unreachable():
    r = analyze(simple(annual_savings=20, horizon_years=3))
    assert r.break_even_adoption_rate > 1
    assert any("even at 100% adoption" in n for n in r.notes)


def test_break_even_adoption_makes_npv_zero():
    r = analyze(simple(annual_savings=80, monthly_operating_cost=1))
    a = r.break_even_adoption_rate
    assert 0 < a < 1
    check = analyze(simple(annual_savings=80, monthly_operating_cost=1, adoption_rate=a))
    assert check.npv == pytest.approx(0, abs=1e-6)


def test_non_conventional_cash_flows_do_not_report_irr():
    rate, reason = irr([-100, 230, -132])      # two sign changes
    assert rate is None
    assert "more than once" in reason


def test_zero_discount_rate_npv_equals_simple_sum():
    r = analyze(simple(discount_rate=0))
    assert r.npv == pytest.approx(50)


def test_checkpoints_exist_even_with_short_horizon():
    r = analyze(simple(horizon_years=2))
    assert len(r.cash_flows) == 3              # headline metrics: 2 years
    assert r.checkpoints["year_5_cumulative_net"] == pytest.approx(150)


@pytest.mark.parametrize("field,value", [
    ("implementation_cost", -1), ("monthly_operating_cost", -5), ("adoption_rate", 1.5),
    ("revenue_margin", -0.1), ("discount_rate", 1.2), ("horizon_years", 0),
    ("horizon_years", 11), ("implementation_delay_months", -1),
])
def test_invalid_inputs_are_rejected(field, value):
    with pytest.raises(FinancialInputError):
        analyze(simple(**{field: value}))
