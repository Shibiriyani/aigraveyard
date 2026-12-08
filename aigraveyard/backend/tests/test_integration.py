"""
Integration tests: HTTP API -> services -> PostgreSQL -> engine.

Each test gets its own demo workspace (fixture `ws`), which also exercises the
isolation model on every test.
"""

import json
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text

from app.engine import finance, recommendation, risk, scoring

SEED = json.loads((Path(__file__).resolve().parents[2] / "database/seed/sample_initiatives.json").read_text())
SCORES = {"business_impact": 8, "financial_return": 7, "technical_feasibility": 7, "customer_value": 8,
          "organizational_readiness": 7, "implementation_complexity": 5, "data_readiness": 7, "risk_and_compliance": 5}
FIN = {"implementation_cost": 120000, "monthly_operating_cost": 3000, "annual_savings": 150000,
       "adoption_rate": 0.8, "implementation_delay_months": 3}
NEW = {"name": "Test initiative", "department": "Operations",
       "business_problem": "Manual reconciliation takes too long.",
       "proposed_solution": "Model that matches transactions automatically.",
       "technologies": ["LLM API", "llm api", "ERP integration"], "technical_complexity": "Medium",
       "scores": SCORES, "financials": FIN,
       "risks": [{"category": "data_quality", "probability": 3, "impact": 3}]}

pytestmark = pytest.mark.usefixtures("migrated_db")


def items(c, h, **params):
    return c.get("/api/initiatives", headers=h, params=params).json()


def by_name(c, h, name):
    return next(i for i in items(c, h, page_size=100)["items"] if i["name"] == name)


# ---- Demo workspace & isolation -------------------------------------------------------------------

def test_demo_workspace_is_seeded_and_labelled(ws):
    c, h = ws
    session = c.get("/api/demo/session", headers=h).json()
    assert session["is_demo"] and "fictional" in session["notice"].lower()
    data = items(c, h)
    assert data["total"] == 8
    assert all(i["is_sample"] and i["evaluation"] for i in data["items"])


def test_requests_without_or_with_bad_token_are_rejected(client, migrated_db):
    assert client.get("/api/initiatives").status_code == 401
    assert client.get("/api/initiatives", headers={"X-Workspace-Token": "nope"}).status_code == 401


def test_visitors_cannot_see_or_modify_each_others_data(client):
    a = {"X-Workspace-Token": client.post("/api/demo/session").json()["token"]}
    b = {"X-Workspace-Token": client.post("/api/demo/session").json()["token"]}
    a_item = by_name(client, a, "Fraud detection system")
    # B cannot read, edit, evaluate or delete A's initiative
    assert client.get(f"/api/initiatives/{a_item['id']}", headers=b).status_code == 404
    assert client.patch(f"/api/initiatives/{a_item['id']}", headers=b, json={"name": "Hacked"}).status_code == 404
    assert client.post(f"/api/initiatives/{a_item['id']}/evaluate", headers=b).status_code == 404
    assert client.delete(f"/api/initiatives/{a_item['id']}", headers=b).status_code == 404
    # A's change is invisible to B
    client.post("/api/initiatives", headers=a, json=NEW)
    assert items(client, a)["total"] == 9 and items(client, b)["total"] == 8


def test_reset_restores_samples_and_default_settings(ws):
    c, h = ws
    c.post("/api/initiatives", headers=h, json=NEW)
    c.put("/api/settings/weights", headers=h, json={"weights": {**scoring.default_weights(),
                                                                 "business_impact": 30, "financial_return": 15}})
    assert c.post("/api/demo/reset", headers=h).status_code == 200
    assert items(c, h)["total"] == 8
    assert c.get("/api/settings", headers=h).json()["criteria"][0]["weight"] == 25


# ---- CRUD & persistence -------------------------------------------------------------------------------

def test_create_read_update_persists_to_database(ws, migrated_db):
    c, h = ws
    created = c.post("/api/initiatives", headers=h, json=NEW).json()
    assert created["technologies"] == ["ERP integration", "LLM API"]      # de-duplicated, case-insensitive
    assert created["completeness"]["ready_to_evaluate"]
    upd = c.patch(f"/api/initiatives/{created['id']}", headers=h,
                  json={"status": "Under review", "scores": {"customer_value": 9}}).json()
    assert upd["status"] == "Under review" and upd["scores"]["customer_value"] == 9
    assert upd["scores"]["business_impact"] == 8                          # other scores untouched
    # verify through an independent database connection
    with create_engine(migrated_db).connect() as conn:
        row = conn.execute(text("SELECT status FROM initiatives WHERE id = :id"), {"id": created["id"]}).one()
        n = conn.execute(text("SELECT count(*) FROM evaluation_scores WHERE initiative_id = :id"),
                         {"id": created["id"]}).scalar()
    assert row.status == "Under review" and n == 8


def test_draft_can_be_saved_incomplete_but_not_evaluated(ws):
    c, h = ws
    draft = c.post("/api/initiatives", headers=h, json={k: NEW[k] for k in
                                                        ("name", "business_problem", "proposed_solution")}).json()
    assert not draft["completeness"]["ready_to_evaluate"]
    r = c.post(f"/api/initiatives/{draft['id']}/evaluate", headers=h)
    assert r.status_code == 422 and any("Financial assumptions" in m for m in r.json()["detail"])
    c.patch(f"/api/initiatives/{draft['id']}", headers=h, json={"scores": SCORES, "financials": FIN})
    assert c.post(f"/api/initiatives/{draft['id']}/evaluate", headers=h).status_code == 201


@pytest.mark.parametrize("patch", [
    {"scores": {**SCORES, "business_impact": 11}},
    {"scores": {"not_a_criterion": 5}},
    {"financials": {**FIN, "implementation_cost": -1}},
    {"financials": {**FIN, "adoption_rate": 1.2}},
    {"risks": [{"category": "aliens", "probability": 3, "impact": 3}]},
    {"risks": [{"category": "data_quality", "probability": 6, "impact": 3}]},
    {"risks": [{"category": "data_quality", "probability": 2, "impact": 3},
               {"category": "data_quality", "probability": 3, "impact": 3}]},
    {"name": "x"},
    {"business_problem": "short"},
    {"unexpected_field": 1},
])
def test_invalid_input_is_rejected_with_422(ws, patch):
    c, h = ws
    r = c.post("/api/initiatives", headers=h, json={**NEW, **patch})
    assert r.status_code == 422


def test_duplicate_name_returns_409(ws):
    c, h = ws
    r = c.post("/api/initiatives", headers=h, json={**NEW, "name": "Fraud detection system"})
    assert r.status_code == 409 and "already exists" in r.json()["detail"][0]


def test_unknown_or_malformed_ids_return_404(ws):
    c, h = ws
    assert c.get("/api/initiatives/not-a-uuid", headers=h).status_code == 404
    assert c.get("/api/initiatives/00000000-0000-0000-0000-000000000000", headers=h).status_code == 404


def test_duplicate_archive_unarchive_delete(ws):
    c, h = ws
    src = by_name(c, h, "AI customer support assistant")
    copy = c.post(f"/api/initiatives/{src['id']}/duplicate", headers=h).json()
    assert copy["name"] == "AI customer support assistant (copy)" and copy["status"] == "Draft"
    assert copy["latest_evaluation"] is None                               # history not copied
    assert c.get(f"/api/initiatives/{copy['id']}/evaluations", headers=h).json()["items"] == []
    c.post(f"/api/initiatives/{src['id']}/archive", headers=h)
    assert src["id"] not in [i["id"] for i in items(c, h, page_size=100)["items"]]
    assert src["id"] in [i["id"] for i in items(c, h, archived=True)["items"]]
    assert c.get("/api/portfolio/summary", headers=h).json()["total_initiatives"] == 8   # 8 - archived + copy
    c.post(f"/api/initiatives/{src['id']}/unarchive", headers=h)
    assert c.delete(f"/api/initiatives/{copy['id']}", headers=h).status_code == 204
    assert c.get(f"/api/initiatives/{copy['id']}", headers=h).status_code == 404


# ---- Search, filter, sort, paginate ------------------------------------------------------------------------

def test_search_filter_sort_paginate(ws):
    c, h = ws
    assert [i["name"] for i in items(c, h, q="fraud")["items"]] == ["Fraud detection system"]
    assert items(c, h, q="FINANCE")["total"] == 2                       # matches department, case-insensitive
    assert {i["evaluation"]["recommendation"] for i in items(c, h, recommendation="Reassess")["items"]} == {"Reassess"}
    assert items(c, h, risk_level="Critical")["total"] == 1
    npvs = [i["evaluation"]["npv"] for i in items(c, h, sort="npv", order="asc")["items"]]
    assert npvs == sorted(npvs)
    p1, p2 = items(c, h, page=1, page_size=5, sort="name", order="asc"), items(c, h, page=2, page_size=5, sort="name", order="asc")
    assert p1["total"] == 8 and len(p1["items"]) == 5 and len(p2["items"]) == 3
    assert not {i["id"] for i in p1["items"]} & {i["id"] for i in p2["items"]}
    assert c.get("/api/initiatives", headers=h, params={"sort": "drop table"}).status_code == 422


# ---- Calculation consistency --------------------------------------------------------------------------------

def test_saved_evaluation_matches_engine_exactly(ws):
    """Financial and scoring consistency: API/DB results equal a direct engine call."""
    c, h = ws
    ini = c.post("/api/initiatives", headers=h, json=NEW).json()
    run = c.post(f"/api/initiatives/{ini['id']}/evaluate", headers=h).json()
    fin = finance.analyze(finance.FinancialInputs(**FIN))
    sc = scoring.score(SCORES)
    rk = risk.assess([risk.RiskItem("data_quality", 3, 3)])
    rec = recommendation.recommend(sc.total, fin, rk)
    assert run["score"] == pytest.approx(sc.total, abs=0.01)
    assert run["npv"] == pytest.approx(fin.npv, abs=0.01)
    assert run["roi"] == pytest.approx(fin.roi, abs=1e-4)
    assert run["irr"] == pytest.approx(fin.irr, abs=1e-4)
    assert run["payback_years"] == pytest.approx(fin.payback_years, abs=0.01)
    assert run["recommendation"] == rec.status
    assert len(run["result"]["financials"]["projection"]) >= 5


def test_every_sample_matches_engine(ws):
    c, h = ws
    for item in SEED["initiatives"]:
        row = by_name(c, h, item["name"])["evaluation"]
        fin = finance.analyze(finance.FinancialInputs(**item["financials"]))
        sc = scoring.score(item["scores"])
        assert row["score"] == pytest.approx(sc.total, abs=0.01), item["name"]
        assert row["npv"] == pytest.approx(fin.npv, abs=0.01), item["name"]


def test_undefined_metrics_stay_null_not_zero(ws):
    c, h = ws
    ini = c.post("/api/initiatives", headers=h, json={**NEW, "financials": {**FIN, "implementation_cost": 0}}).json()
    run = c.post(f"/api/initiatives/{ini['id']}/evaluate", headers=h).json()
    assert run["roi"] is None and run["irr"] is None
    assert any("ROI is undefined" in n for n in run["result"]["financials"]["notes"])


def test_revenue_without_margin_marks_evaluation_incomplete(ws):
    c, h = ws
    ini = c.post("/api/initiatives", headers=h, json={
        **NEW, "scores": {k: (10 if k not in ("implementation_complexity", "risk_and_compliance") else 1) for k in SCORES},
        "financials": {**FIN, "annual_revenue_impact": 500000}}).json()
    assert any("Contribution margin" in m for m in ini["completeness"]["missing"])
    run = c.post(f"/api/initiatives/{ini['id']}/evaluate", headers=h).json()
    assert run["financials_complete"] is False
    assert run["recommendation"] == "Reassess"                             # capped despite a perfect score
    c.patch(f"/api/initiatives/{ini['id']}", headers=h, json={"financials": {**FIN, "annual_revenue_impact": 500000,
                                                                             "revenue_margin": 0.3}})
    run2 = c.post(f"/api/initiatives/{ini['id']}/evaluate", headers=h).json()
    assert run2["financials_complete"] is True and run2["recommendation"] == "Pursue"


# ---- Risk override ----------------------------------------------------------------------------------------------

def test_critical_risk_override_and_its_removal(ws):
    c, h = ws
    fraud = by_name(c, h, "Fraud detection system")
    detail = c.get(f"/api/evaluations/{fraud['evaluation']['run_id']}", headers=h).json()
    rec = detail["result"]["recommendation"]
    assert rec["base_status"] == "Pilot first" and rec["status"] == "Reassess"
    assert any("Regulatory compliance" in o for o in rec["overrides"])
    ini = c.get(f"/api/initiatives/{fraud['id']}", headers=h).json()
    risks = [{**{k: r[k] for k in ("category", "probability", "impact")},
              "status": "resolved" if r["category"] == "regulatory_compliance" else r["status"]} for r in ini["risks"]]
    c.patch(f"/api/initiatives/{fraud['id']}", headers=h, json={"risks": risks})
    run = c.post(f"/api/initiatives/{fraud['id']}/evaluate", headers=h).json()
    assert run["recommendation"] == "Pilot first"


# ---- History & settings ----------------------------------------------------------------------------------------

def test_history_is_preserved_when_weights_change(ws):
    c, h = ws
    item = by_name(c, h, "Automated invoice processing")
    first = item["evaluation"]
    new_weights = {**scoring.default_weights(), "business_impact": 10, "customer_value": 30}
    assert c.put("/api/settings/weights", headers=h, json={"weights": new_weights}).status_code == 200
    assert by_name(c, h, "Automated invoice processing")["evaluation"]["stale"] is True
    second = c.post(f"/api/initiatives/{item['id']}/evaluate", headers=h).json()
    assert second["score"] != first["score"]
    hist = c.get(f"/api/initiatives/{item['id']}/evaluations", headers=h).json()["items"]
    assert [x["run_id"] for x in hist] == [second["run_id"], first["run_id"]]
    old = c.get(f"/api/evaluations/{first['run_id']}", headers=h).json()
    assert old["score"] == first["score"]                                 # unchanged
    assert old["inputs_snapshot"]["weights"]["business_impact"] == 25      # old weights frozen in snapshot


def test_history_is_preserved_when_assumptions_change(ws):
    c, h = ws
    item = by_name(c, h, "Intelligent document processing")
    ini = c.get(f"/api/initiatives/{item['id']}", headers=h).json()
    c.patch(f"/api/initiatives/{item['id']}", headers=h,
            json={"financials": {**{k: v for k, v in ini["financials"].items() if v is not None}, "annual_savings": 50000}})
    new = c.post(f"/api/initiatives/{item['id']}/evaluate", headers=h).json()
    old = c.get(f"/api/evaluations/{item['evaluation']['run_id']}", headers=h).json()
    assert old["inputs_snapshot"]["assumptions"]["annual_savings"] == 110000
    assert new["npv"] < old["npv"]


@pytest.mark.parametrize("weights", [
    {**scoring.default_weights(), "business_impact": 30},           # totals 105
    {**scoring.default_weights(), "business_impact": -5, "financial_return": 50},
    {k: v for k, v in scoring.default_weights().items() if k != "data_readiness"},
])
def test_invalid_weights_rejected(ws, weights):
    c, h = ws
    r = c.put("/api/settings/weights", headers=h, json={"weights": weights})
    assert r.status_code == 422


def test_criterion_can_be_disabled_with_zero_weight(ws):
    c, h = ws
    w = {**scoring.default_weights(), "data_readiness": 0, "business_impact": 30}
    s = c.put("/api/settings/weights", headers=h, json={"weights": w}).json()
    assert next(x for x in s["criteria"] if x["key"] == "data_readiness")["enabled"] is False


def test_thresholds_validated_and_applied(ws):
    c, h = ws
    bad = c.put("/api/settings/thresholds", headers=h, json={"pursue": 50, "pilot": 60, "reassess": 40})
    assert bad.status_code == 422
    c.put("/api/settings/thresholds", headers=h, json={"pursue": 70, "pilot": 55, "reassess": 35})
    support = by_name(c, h, "AI customer support assistant")             # score 70.0
    assert c.post(f"/api/initiatives/{support['id']}/evaluate", headers=h).json()["recommendation"] == "Pursue"


# ---- Dashboard aggregation & comparison ----------------------------------------------------------------------------

def test_dashboard_aggregates_match_engine_totals(ws):
    c, h = ws
    s = c.get("/api/portfolio/summary", headers=h).json()
    results = [finance.analyze(finance.FinancialInputs(**i["financials"])) for i in SEED["initiatives"]]
    inv = sum(i["financials"]["implementation_cost"] for i in SEED["initiatives"])
    net = sum(r.total_net_benefit for r in results)
    assert s["total_investment"] == pytest.approx(inv)
    assert s["annual_benefit"] == pytest.approx(sum(r.annual_gross_benefit for r in results), abs=0.1)
    assert s["portfolio_roi"] == pytest.approx((net - inv) / inv, abs=1e-4)   # from totals, not an average
    assert s["portfolio_roi"] != pytest.approx(sum(r.roi for r in results) / len(results), abs=1e-3)
    assert s["average_score"] == pytest.approx(sum(scoring.score(i["scores"]).total for i in SEED["initiatives"]) / 8,
                                               abs=0.01)
    assert {d["status"]: d["count"] for d in s["recommendation_distribution"]} == \
        {"Pursue": 1, "Pilot first": 1, "Reassess": 4, "Do not pursue": 2}
    assert sum(d["investment"] for d in s["investment_by_department"]) == pytest.approx(inv)
    assert "Fraud detection system" in [x["name"] for x in s["high_risk"]]
    assert len(s["matrix"]) == 8 and all(p["business_impact"] for p in s["matrix"])
    for row in s["benefits_vs_costs"]:                                    # benefits - costs == net position
        assert row["horizon_benefits"] - row["horizon_costs"] == pytest.approx(row["total_net_benefit"] - row["investment"], abs=0.05)


def test_compare(ws):
    c, h = ws
    ids = [by_name(c, h, n)["id"] for n in ("Automated invoice processing", "Fraud detection system")]
    data = c.get("/api/portfolio/compare", headers=h, params={"ids": ",".join(ids)}).json()["items"]
    assert [d["name"] for d in data] == ["Automated invoice processing", "Fraud detection system"]
    assert data[1]["risk_level"] == "Critical" and data[1]["overrides"]
    assert len(data[0]["criteria"]) == 8
    assert c.get("/api/portfolio/compare", headers=h, params={"ids": ids[0]}).status_code == 422


# ---- Scenarios & financial preview -----------------------------------------------------------------------------------

def test_scenarios_presets_ordering_and_rules(ws):
    c, h = ws
    item = by_name(c, h, "AI customer support assistant")
    sc = c.post(f"/api/initiatives/{item['id']}/scenarios/presets", headers=h).json()["items"]
    npv = {s["scenario_type"]: s["result"]["npv"] for s in sc}
    assert npv["optimistic"] > npv["base"] > npv["pessimistic"]
    base = next(s for s in sc if s["scenario_type"] == "base")
    assert c.delete(f"/api/initiatives/{item['id']}/scenarios/{base['id']}", headers=h).status_code == 422
    custom = c.post(f"/api/initiatives/{item['id']}/scenarios", headers=h,
                    json={"name": "Vendor price rise", "assumptions": {**base["assumptions"],
                                                                        "monthly_operating_cost": 12000}}).json()
    dup = c.post(f"/api/initiatives/{item['id']}/scenarios", headers=h,
                 json={"name": "vendor PRICE rise", "assumptions": base["assumptions"]})
    assert dup.status_code == 409
    run = c.post(f"/api/initiatives/{item['id']}/evaluate", headers=h, json={"scenario_id": custom["id"]}).json()
    assert run["scenario_name"] == "Vendor price rise"
    # a scenario run does not replace the base-case result on the dashboard
    assert by_name(c, h, "AI customer support assistant")["evaluation"]["run_id"] == item["evaluation"]["run_id"]


def test_financial_preview_horizons(ws):
    c, h = ws
    item = by_name(c, h, "Supply chain optimization")
    three = c.post(f"/api/initiatives/{item['id']}/financials/preview", headers=h, json={"horizon_years": 3}).json()
    five = c.post(f"/api/initiatives/{item['id']}/financials/preview", headers=h, json={"horizon_years": 5}).json()
    assert len(three["cash_flows"]) == 4 and len(five["cash_flows"]) == 6
    assert three["npv"] < five["npv"]
    assert c.post(f"/api/initiatives/{item['id']}/financials/preview", headers=h,
                  json={"horizon_years": 0}).status_code == 422
