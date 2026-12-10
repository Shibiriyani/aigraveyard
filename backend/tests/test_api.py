from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

SCORES = {"business_impact": 8, "financial_return": 7, "technical_feasibility": 7, "customer_value": 8,
          "organizational_readiness": 7, "implementation_complexity": 5, "data_readiness": 7,
          "risk_and_compliance": 5}
FIN = {"implementation_cost": 100000, "monthly_operating_cost": 2000, "annual_savings": 90000}


def test_health():
    assert client.get("/health").json() == {"status": "ok"}


def test_criteria_listed():
    assert len(client.get("/api/criteria").json()) == 8


def test_evaluate_returns_all_sections():
    body = client.post("/api/evaluate", json={"scores": SCORES, "financials": FIN}).json()
    assert set(body) == {"score", "financials", "risks", "recommendation"}
    assert body["recommendation"]["reasons"]


def test_invalid_financials_return_422():
    r = client.post("/api/financials", json={**FIN, "implementation_cost": -5})
    assert r.status_code == 422


def test_bad_weights_return_422_with_message():
    weights = {k: 10 for k in SCORES}            # totals 80
    r = client.post("/api/score", json={"scores": SCORES, "weights": weights})
    assert r.status_code == 422
    assert "total 100" in r.json()["detail"][0]


def test_samples_are_labelled_fictional_and_cover_all_outcomes():
    body = client.get("/api/samples").json()
    assert "FICTIONAL" in body["notice"]
    assert all(i["is_sample"] for i in body["initiatives"])
    statuses = {i["recommendation"] for i in body["initiatives"]}
    assert {"Pursue", "Pilot first", "Reassess", "Do not pursue"} <= statuses
