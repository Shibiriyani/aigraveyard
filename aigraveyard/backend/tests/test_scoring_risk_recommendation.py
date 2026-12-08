import pytest

from app.engine import scoring
from app.engine.finance import FinancialInputs, analyze
from app.engine.recommendation import (DO_NOT, PILOT, PURSUE, REASSESS, Rules, Thresholds,
                                       recommend)
from app.engine.risk import RiskInputError, RiskItem, assess, severity_level

ALL_KEYS = [c.key for c in scoring.DEFAULT_CRITERIA]


def uniform(value):
    return {k: value for k in ALL_KEYS}


# --- Scoring ---------------------------------------------------------------

def test_default_weights_total_100():
    assert sum(scoring.default_weights().values()) == 100


def test_best_possible_scores_100_and_worst_scores_0():
    best = {c.key: (10 if c.direction == scoring.HIGHER_IS_BETTER else 1) for c in scoring.DEFAULT_CRITERIA}
    worst = {c.key: (1 if c.direction == scoring.HIGHER_IS_BETTER else 10) for c in scoring.DEFAULT_CRITERIA}
    assert scoring.score(best).total == pytest.approx(100)
    assert scoring.score(worst).total == pytest.approx(0)


def test_lower_is_better_criteria_are_flipped():
    s = uniform(5)
    s["implementation_complexity"] = 2
    result = scoring.score(s)
    c = next(x for x in result.contributions if x.key == "implementation_complexity")
    assert c.favourable_score == 9
    assert c.points == pytest.approx(5 * 8 / 9)
    assert "flipped" in c.explanation


def test_contributions_sum_to_total():
    result = scoring.score({**uniform(6), "business_impact": 9})
    assert sum(c.points for c in result.contributions) == pytest.approx(result.total)


def test_custom_weights_change_the_score():
    s = {**uniform(5), "business_impact": 10}
    heavy = {**scoring.default_weights(), "business_impact": 45, "financial_return": 0}
    assert scoring.score(s, heavy).total > scoring.score(s).total


def test_weights_must_total_100():
    bad = {**scoring.default_weights(), "business_impact": 30}
    with pytest.raises(scoring.ScoringError, match="total 100"):
        scoring.score(uniform(5), bad)


def test_scores_outside_1_to_10_rejected():
    with pytest.raises(scoring.ScoringError):
        scoring.score({**uniform(5), "customer_value": 11})


def test_missing_score_rejected():
    s = uniform(5)
    del s["data_readiness"]
    with pytest.raises(scoring.ScoringError, match="Missing"):
        scoring.score(s)


# --- Risk ------------------------------------------------------------------

@pytest.mark.parametrize("sev,level", [(1, "Low"), (4, "Low"), (5, "Medium"), (9, "Medium"),
                                       (10, "High"), (14, "High"), (15, "Critical"), (25, "Critical")])
def test_severity_bands(sev, level):
    assert severity_level(sev) == level


def test_resolved_critical_risk_is_not_unresolved():
    summary = assess([RiskItem("data_privacy", 5, 5, "resolved"), RiskItem("cybersecurity", 4, 4, "open")])
    assert summary.unresolved_critical == ["Cybersecurity"]
    assert summary.risks[0].severity == 25           # sorted highest first
    assert summary.average_severity == pytest.approx((25 + 16) / 2)


def test_invalid_risk_rejected():
    with pytest.raises(RiskInputError):
        assess([RiskItem("not_a_category", 6, 0)])


def test_no_risks_gives_no_average():
    assert assess([]).average_severity is None


# --- Recommendation ----------------------------------------------------------

def positive_npv():
    return analyze(FinancialInputs(implementation_cost=100, monthly_operating_cost=0, annual_savings=80, horizon_years=3))


def negative_npv():
    return analyze(FinancialInputs(implementation_cost=100, monthly_operating_cost=0, annual_savings=10, horizon_years=3))


@pytest.mark.parametrize("score,status", [(90, PURSUE), (75, PURSUE), (74.9, PILOT), (60, PILOT),
                                          (59, REASSESS), (40, REASSESS), (39.9, DO_NOT)])
def test_threshold_bands(score, status):
    assert recommend(score).status == status


def test_custom_thresholds():
    assert recommend(70, thresholds=Thresholds(pursue=65, pilot=50, reassess=30)).status == PURSUE


def test_invalid_thresholds_rejected():
    with pytest.raises(ValueError):
        recommend(50, thresholds=Thresholds(pursue=50, pilot=60, reassess=40))


def test_negative_npv_caps_pursue_at_pilot():
    r = recommend(90, negative_npv())
    assert r.base_status == PURSUE and r.status == PILOT
    assert r.overrides


def test_negative_npv_rule_can_be_disabled():
    assert recommend(90, negative_npv(), rules=Rules(require_positive_npv_for_pursue=False)).status == PURSUE


def test_unresolved_critical_risk_overrides_favourable_financials():
    risks = assess([RiskItem("regulatory_compliance", 4, 5, "open")])
    r = recommend(90, positive_npv(), risks)
    assert r.status == REASSESS
    assert any("Regulatory compliance" in o for o in r.overrides)


def test_critical_override_never_upgrades():
    risks = assess([RiskItem("regulatory_compliance", 4, 5, "open")])
    assert recommend(20, positive_npv(), risks).status == DO_NOT


def test_every_recommendation_has_reasons():
    r = recommend(65, positive_npv(), assess([RiskItem("data_quality", 3, 4)]))
    assert len(r.reasons) == 3


def test_incomplete_financials_cap_at_reassess():
    incomplete = analyze(FinancialInputs(implementation_cost=100, monthly_operating_cost=0, annual_savings=80,
                                         annual_revenue_impact=500, horizon_years=3))
    r = recommend(90, incomplete)
    assert r.base_status == PURSUE and r.status == REASSESS
    assert any("revenue_margin" in o for o in r.overrides)
