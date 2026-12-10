"""
Tests for the launch-readiness phase: reports, exports, rule-based review, the optional AI
assistant (with a stub model, no network), abuse limits, resource caps, health checks and
HTTP hardening. All run against PostgreSQL.
"""

import csv
import io

import pytest
from pypdf import PdfReader

from app import security
from app.config import Settings, settings
from app.services import assistant

pytestmark = pytest.mark.usefixtures("migrated_db")

NEW = {"name": "Report test", "business_problem": "Manual reconciliation is slow.",
       "proposed_solution": "Model that matches transactions automatically.",
       "scores": {k: 6 for k in ["business_impact", "financial_return", "technical_feasibility", "customer_value",
                                 "organizational_readiness", "implementation_complexity", "data_readiness",
                                 "risk_and_compliance"]},
       "financials": {"implementation_cost": 120000, "monthly_operating_cost": 3000, "annual_savings": 150000}}


def by_name(c, h, name):
    return next(i for i in c.get("/api/initiatives", headers=h, params={"page_size": 100}).json()["items"] if i["name"] == name)


def pdf_text(content: bytes) -> str:
    return "\n".join(p.extract_text() for p in PdfReader(io.BytesIO(content)).pages)


def money(v):
    return f"{'-' if v < 0 else ''}${abs(v):,.0f}"


# ---- Reports ------------------------------------------------------------------------------------------

def test_initiative_pdf_contains_backend_figures(ws):
    c, h = ws
    item = by_name(c, h, "Fraud detection system")
    run = c.get(f"/api/evaluations/{item['evaluation']['run_id']}", headers=h).json()
    f = run["result"]["financials"]
    r = c.get(f"/api/initiatives/{item['id']}/report.pdf", headers=h)
    assert r.status_code == 200 and r.headers["content-type"] == "application/pdf"
    assert "attachment" in r.headers["content-disposition"]
    text = pdf_text(r.content)
    for needle in ["Executive summary", "Initiative overview", "Recommendation rationale", "Financial projections",
                   "Weighted evaluation scorecard", "Risk assessment", "Scenario comparison", "Key assumptions",
                   "Limitations", "FICTIONAL SAMPLE DATA", "Reassess", money(f["npv"]), f"{f['roi'] * 100:.1f}%",
                   f"{f['irr'] * 100:.1f}%", f"{f['payback_years']:.1f} years", f"{run['result']['score']['total']:.1f} / 100",
                   "Regulatory compliance"]:
        assert needle in text, needle
    for row in f["projection"][:5]:                          # every projected cash flow is printed exactly
        assert money(row["net_cash_flow"]) in text


def test_undefined_metrics_print_na_in_pdf(ws):
    c, h = ws
    ini = c.post("/api/initiatives", headers=h, json={**NEW, "financials": {**NEW["financials"], "implementation_cost": 0}}).json()
    c.post(f"/api/initiatives/{ini['id']}/evaluate", headers=h)
    text = pdf_text(c.get(f"/api/initiatives/{ini['id']}/report.pdf", headers=h).content)
    assert "ROI n/a" in text.replace("\n", " ") or "ROI\nn/a" in text


def test_report_requires_evaluation(ws):
    c, h = ws
    ini = c.post("/api/initiatives", headers=h, json={k: NEW[k] for k in ("name", "business_problem", "proposed_solution")}).json()
    r = c.get(f"/api/initiatives/{ini['id']}/report.pdf", headers=h)
    assert r.status_code == 422 and "Evaluate" in r.json()["detail"][0]


def test_portfolio_pdf_matches_summary(ws):
    c, h = ws
    s = c.get("/api/portfolio/summary", headers=h).json()
    text = pdf_text(c.get("/api/portfolio/report.pdf", headers=h).content)
    assert money(s["total_investment"]) in text and money(s["portfolio_npv"]) in text
    assert f"{s['portfolio_roi'] * 100:.1f}%" in text
    assert "not by averaging" in text and "Fictional sample data" in text


def test_portfolio_csv_matches_api(ws):
    c, h = ws
    r = c.get("/api/portfolio/export.csv", headers=h)
    assert r.headers["content-type"].startswith("text/csv")
    rows = list(csv.DictReader(io.StringIO(r.text)))
    api = {i["name"]: i["evaluation"] for i in c.get("/api/initiatives", headers=h, params={"page_size": 100}).json()["items"]}
    assert len(rows) == 8
    for row in rows:
        e = api[row["initiative"]]
        assert float(row["score"]) == pytest.approx(e["score"])
        assert float(row["npv"]) == pytest.approx(e["npv"])
        assert row["recommendation"] == e["recommendation"]
        assert (row["roi"] == "") == (e["roi"] is None)          # undefined stays blank, never 0
    assert [float(x["score"]) for x in rows] == sorted((float(x["score"]) for x in rows), reverse=True)


def test_initiative_csv_long_format(ws):
    c, h = ws
    item = by_name(c, h, "Supply chain optimization")
    rows = list(csv.DictReader(io.StringIO(c.get(f"/api/initiatives/{item['id']}/export.csv", headers=h).text)))
    npv = next(r for r in rows if r["metric"] == "npv")
    assert float(npv["value"]) == pytest.approx(item["evaluation"]["npv"], abs=0.01)
    assert {r["section"] for r in rows} == {"summary", "financials", "assumptions", "projection", "scorecard", "risks"}
    assert len([r for r in rows if r["section"] == "projection" and r["metric"] == "net_cash_flow"]) == 6   # years 0-5


def test_csv_neutralises_formula_injection(ws):
    c, h = ws
    ini = c.post("/api/initiatives", headers=h, json={**NEW, "name": "=HYPERLINK(\"http://x\")"}).json()
    c.post(f"/api/initiatives/{ini['id']}/evaluate", headers=h)
    text = c.get("/api/portfolio/export.csv", headers=h).text
    assert "'=HYPERLINK" in text


def test_exports_are_workspace_scoped(client):
    a = {"X-Workspace-Token": client.post("/api/demo/session").json()["token"]}
    b = {"X-Workspace-Token": client.post("/api/demo/session").json()["token"]}
    a_id = by_name(client, a, "Fraud detection system")["id"]
    assert client.get(f"/api/initiatives/{a_id}/report.pdf", headers=b).status_code == 404
    assert client.get(f"/api/initiatives/{a_id}/export.csv", headers=b).status_code == 404


# ---- Rule-based review --------------------------------------------------------------------------------

def test_review_flags_weak_assumptions(ws):
    c, h = ws
    ini = c.post("/api/initiatives", headers=h, json={**NEW, "timeline_months": 6, "financials": {
        **NEW["financials"], "monthly_operating_cost": 0, "annual_revenue_impact": 50000}}).json()
    codes = {f["code"] for f in c.get(f"/api/initiatives/{ini['id']}/review", headers=h).json()["findings"]}
    assert {"margin_missing", "adoption_full", "no_opex", "delay_vs_timeline", "no_risks", "no_sources"} <= codes


# ---- AI assistant -------------------------------------------------------------------------------------

def test_assistant_disabled_without_key(ws):
    c, h = ws
    assert c.get("/api/assistant/status").json()["enabled"] is False
    r = c.post("/api/assistant", headers=h, json={"task": "portfolio_summary"})
    assert r.status_code == 503 and "work without it" in r.json()["detail"][0]


@pytest.fixture
def stub_ai(monkeypatch):
    calls = []
    monkeypatch.setattr(settings, "ai_api_key", "test-key")
    def fake(system, user):
        calls.append((system, user))
        return fake.reply
    fake.reply = ""
    monkeypatch.setattr(assistant, "call_model", fake)
    return fake, calls


def test_assistant_is_grounded_labelled_and_figures_checked(ws, stub_ai):
    c, h = ws
    fake, calls = stub_ai
    item = by_name(c, h, "Fraud detection system")
    npv = item["evaluation"]["npv"]
    fake.reply = (f"The engine recommends Reassess. NPV is ${npv:,.0f} and ROI {item['evaluation']['roi'] * 100:.0f}%. "
                  "If adoption doubled, NPV would reach $2,400,000.")          # last figure is invented
    r = c.post("/api/assistant", headers=h, json={"task": "explain_evaluation", "initiative_id": item["id"]}).json()
    assert r["ai_generated"] is True and "AI-generated" in r["disclaimer"]
    assert f"${npv:,.0f}" in r["figure_check"]["verified"]
    assert "$2,400,000" in r["figure_check"]["unverified"]
    system, prompt = calls[0]
    assert "Never invent" in system and "<user_text>" in prompt
    assert f"{round(npv, 2)}" in prompt or str(npv)[:6] in prompt              # real results were in the context


def test_assistant_never_sees_other_workspaces(client, stub_ai):
    fake, calls = stub_ai
    fake.reply = "Summary."
    a = {"X-Workspace-Token": client.post("/api/demo/session").json()["token"]}
    b = {"X-Workspace-Token": client.post("/api/demo/session").json()["token"]}
    client.post("/api/initiatives", headers=a, json={**NEW, "name": "Secret A project"})
    client.post("/api/assistant", headers=b, json={"task": "portfolio_summary"})
    assert "Secret A project" not in calls[-1][1]


def test_assistant_validation(ws, stub_ai):
    c, h = ws
    assert c.post("/api/assistant", headers=h, json={"task": "review_initiative"}).status_code == 422
    assert c.post("/api/assistant", headers=h, json={"task": "opportunities"}).status_code == 422
    assert c.post("/api/assistant", headers=h, json={"task": "hack"}).status_code == 422
    assert c.post("/api/assistant", headers=h, json={"task": "portfolio_summary", "question": "x" * 1001}).status_code == 422


def test_figure_checker_units():
    ctx = {"npv": 570803.21, "roi": 2.5543, "weight": 25, "payback_years": 1.77}
    check = assistant.verify_figures("NPV $570,803, about $571k; ROI 255%; weight 25%; payback 1.8 years; "
                                     "step 3; in 2026 savings of $9,999,999 and 47%.", ctx)
    assert {"$570,803", "$571k", "255%", "25%", "1.8"} <= set(check["verified"])
    assert set(check["unverified"]) == {"$9,999,999", "47%"}


# ---- Abuse limits and caps -----------------------------------------------------------------------------

def test_demo_session_limit_per_ip(client, monkeypatch):
    monkeypatch.setattr(settings, "demo_sessions_per_ip_per_hour", 2)
    assert client.post("/api/demo/session").status_code == 201
    assert client.post("/api/demo/session").status_code == 201
    r = client.post("/api/demo/session")
    assert r.status_code == 429 and int(r.headers["retry-after"]) > 0


def test_active_demo_capacity(client, monkeypatch):
    monkeypatch.setattr(settings, "max_active_demo_workspaces", 0)
    r = client.post("/api/demo/session")
    assert r.status_code == 503 and "capacity" in r.json()["detail"][0]


def test_general_rate_limit(ws, monkeypatch):
    c, h = ws
    monkeypatch.setattr(settings, "rate_limit_per_minute", 3)
    security.limiter.reset()
    codes = [c.get("/api/settings", headers=h).status_code for _ in range(4)]
    assert codes == [200, 200, 200, 429]


def test_report_rate_limit(ws, monkeypatch):
    c, h = ws
    monkeypatch.setattr(settings, "reports_per_hour", 1)
    assert c.get("/api/portfolio/export.csv", headers=h).status_code == 200
    assert c.get("/api/portfolio/export.csv", headers=h).status_code == 429


def test_body_size_limit(ws, monkeypatch):
    c, h = ws
    monkeypatch.setattr(settings, "max_body_bytes", 1000)
    r = c.post("/api/initiatives", headers=h, json={**NEW, "business_problem": "x" * 2000})
    assert r.status_code == 413


def test_initiative_cap(ws, monkeypatch):
    c, h = ws
    monkeypatch.setattr(settings, "max_initiatives", 8)              # the demo already has 8
    r = c.post("/api/initiatives", headers=h, json=NEW)
    assert r.status_code == 409 and "limit" in r.json()["detail"][0]


def test_scenario_cap(ws, monkeypatch):
    c, h = ws
    monkeypatch.setattr(settings, "max_scenarios", 1)
    item = by_name(c, h, "AI customer support assistant")
    assert c.post(f"/api/initiatives/{item['id']}/scenarios/presets", headers=h).status_code == 409


# ---- Health, headers, errors, config -------------------------------------------------------------------

def test_health_checks(client):
    assert client.get("/health").json() == {"status": "ok"}
    ready = client.get("/health/ready").json()
    assert ready["database"] == "ok" and ready["migration"] == "0002_phase3a"


def test_security_headers(ws):
    c, h = ws
    r = c.get("/api/settings", headers=h)
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert r.headers["cache-control"] == "no-store"


def test_unexpected_errors_do_not_leak_details(ws, monkeypatch):
    from fastapi.testclient import TestClient
    from app.main import app
    from app.services import portfolio
    c, h = ws
    monkeypatch.setattr(portfolio, "summary", lambda *a: (_ for _ in ()).throw(RuntimeError("secret SQL detail")))
    r = TestClient(app, raise_server_exceptions=False).get("/api/portfolio/summary", headers=h)
    assert r.status_code == 500
    assert "secret" not in r.text and "reference" in r.json()["detail"][0]


def test_sql_injection_attempts_are_inert(ws):
    c, h = ws
    r = c.get("/api/initiatives", headers=h, params={"q": "' OR 1=1; DROP TABLE initiatives; --"})
    assert r.status_code == 200 and r.json()["total"] == 0
    assert c.get("/api/initiatives", headers=h).json()["total"] == 8


def test_production_config_rejects_unsafe_cors(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://x")
    for origins in (["*"], ["http://example.com"], []):
        cfg = Settings(env="production", cors_origins=origins)
        with pytest.raises(RuntimeError):
            cfg.validate()
    Settings(env="production", cors_origins=["https://aigraveyard.example"]).validate()


def test_what_if_scenarios_do_not_make_base_evaluation_stale(ws):
    c, h = ws
    item = by_name(c, h, "AI customer support assistant")
    c.post(f"/api/initiatives/{item['id']}/scenarios/presets", headers=h)
    assert by_name(c, h, "AI customer support assistant")["evaluation"]["stale"] is False


# ---- Commit before response ---------------------------------------------------------------------------

def test_commit_failure_is_not_reported_as_success(migrated_db, monkeypatch):
    """The database commit must finish before the response is sent.

    Regression test for a CI failure: FastAPI's default dependency scope sent the new workspace
    token before the commit ran, so an immediate request with that token could get 401. If the
    commit runs first, a failing commit must turn into an error response, never a success.
    """
    from fastapi.testclient import TestClient
    from sqlalchemy.orm import Session
    from app.main import app

    def failing_commit(self):
        raise RuntimeError("simulated commit failure")

    monkeypatch.setattr(Session, "commit", failing_commit)
    r = TestClient(app, raise_server_exceptions=False).post("/api/demo/session")
    assert r.status_code == 500, f"commit failed but the client got {r.status_code}"
    assert "token" not in r.text


def test_new_workspace_token_works_immediately(client):
    """A token is usable by the very next request (the commit has landed before it was sent)."""
    for _ in range(20):
        token = client.post("/api/demo/session").json()["token"]
        r = client.get("/api/initiatives?page_size=100", headers={"X-Workspace-Token": token})
        assert r.status_code == 200 and len(r.json()["items"]) == 8
