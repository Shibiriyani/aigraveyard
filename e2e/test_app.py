"""
End-to-end tests: real browser -> Next.js (proxy) -> FastAPI -> PostgreSQL.

Prerequisites: the API and the web app are running (see README "Run locally"). For the
assistant test, start e2e/fake_llm.py and configure the API to use it (see that file);
the test is skipped when the assistant is disabled.
    pip install pytest playwright && playwright install chromium
    APP_URL=http://localhost:3000 pytest e2e -q

Every test starts in a fresh browser context, which creates its own isolated demo
workspace, so tests do not interfere with each other.
"""

import os
import re

import pathlib

import pytest
from playwright.sync_api import Browser, Page, expect, sync_playwright

APP = os.environ.get("APP_URL", "http://localhost:3000")


def settle(pg: Page) -> None:
    """Wait until the page has rendered its data.

    Not "networkidle": a production Next.js build prefetches linked routes in the background,
    so the network may never stay quiet for 500 ms on a slow CI runner (that timed out on
    GitHub Actions). Instead wait for the load event, the web fonts, and for every loading
    marker the app renders (pulsing skeletons, the role=status spinner) to disappear.
    """
    pg.wait_for_load_state("load")
    pg.wait_for_function(
        "document.fonts.status === 'loaded' && "
        "!document.querySelector('.animate-pulse, [role=status] .animate-spin')")


@pytest.fixture(scope="session")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


@pytest.fixture
def page(browser: Browser):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, bypass_csp=True)
    pg = ctx.new_page()
    errors: list[str] = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(APP + "/")
    expect(pg.get_by_role("heading", name="Portfolio overview")).to_be_visible()
    pg.wait_for_function("localStorage.getItem('aigraveyard.workspace-token') !== null")
    settle(pg)
    yield pg
    ctx.close()
    assert not errors, f"Uncaught page errors: {errors}"


def api(page: Page, path: str, method: str = "GET", body=None):
    """Call the API with this browser's workspace token (for verification only)."""
    return page.evaluate(
        """async ([path, method, body]) => {
            const r = await fetch(path, {method, headers: {'Content-Type': 'application/json',
              'X-Workspace-Token': localStorage.getItem('aigraveyard.workspace-token')},
              body: body ? JSON.stringify(body) : undefined});
            return {status: r.status, json: r.status === 204 ? null : await r.json()};
        }""", [path, method, body])


def money_compact(v: float) -> str:
    a = abs(v)
    if a >= 1e6:
        s = f"{a / 1e6:.2f}".rstrip("0").rstrip(".") + "M"
    else:
        s = f"{a / 1e3:.{0 if a >= 1e5 else 1}f}".rstrip("0").rstrip(".") + "k"
    return ("−" if v < 0 else "") + "$" + s


# ---- Dashboard aggregation ----------------------------------------------------------------------

def test_dashboard_shows_backend_aggregates(page: Page):
    s = api(page, "/api/portfolio/summary")["json"]
    kpis = page.get_by_role("region", name="Key figures")
    expect(kpis).to_contain_text(str(s["total_initiatives"]))
    expect(kpis).to_contain_text(money_compact(s["total_investment"]))
    expect(kpis).to_contain_text(f"{round(s['portfolio_roi'] * 100)}%")
    expect(kpis).to_contain_text(f"{s['average_score']:.1f}")
    expect(page.get_by_text("Demo workspace.")).to_be_visible()                  # fictional data labelled


# ---- Create via wizard, validation, persistence, evaluation, history ------------------------------

def test_wizard_validation_create_persist_evaluate(page: Page):
    page.goto(APP + "/initiatives/new")
    page.get_by_role("button", name="Save and continue").click()
    expect(page.get_by_text("Enter a name of at least 2 characters.")).to_be_visible()   # client validation

    page.get_by_label("Initiative name", exact=True).fill("E2E claims triage")
    page.get_by_label("Department", exact=True).fill("Operations")
    page.get_by_label("Business problem", exact=True).fill("Claims are triaged by hand and wait days.")
    page.get_by_label("Proposed AI solution", exact=True).fill("Classifier routes claims to the right queue.")
    page.get_by_role("button", name="Save and continue").click()
    expect(page).to_have_url(re.compile(r"/initiatives/[0-9a-f-]+/edit\?step=2"))
    initiative_id = re.search(r"/initiatives/([0-9a-f-]+)/", page.url).group(1)

    # Step 2: feasibility ratings
    for name, n in [("Technical feasibility rating", "8"), ("Implementation complexity rating", "4"), ("Data readiness rating", "7")]:
        page.get_by_role("radiogroup", name=name).get_by_role("radio", name=n, exact=True).click()
    page.get_by_role("button", name="Save and continue").click()

    # Step 3: invalid then valid financials
    expect(page.get_by_role("heading", name="Financial assumptions")).to_be_visible()
    page.get_by_label("Implementation cost", exact=True).fill("-5")
    page.get_by_role("button", name="Save and continue").click()
    expect(page.get_by_text("Enter a cost of 0 or more.").first).to_be_visible()
    page.get_by_label("Implementation cost", exact=True).fill("100000")
    page.get_by_label("Monthly operating cost", exact=True).fill("2000")
    page.get_by_label("Annual cost savings", exact=True).fill("90000")
    expect(page.get_by_text("Live preview")).to_be_visible()
    expect(page.locator("dd").filter(has_text="$")).not_to_have_count(0)        # backend preview rendered
    page.get_by_role("button", name="Save and continue").click()

    # Step 4 and 5
    for name, n in [("Business impact rating", "8"), ("Financial return rating", "7"), ("Customer value rating", "6"),
                    ("Organizational readiness rating", "7")]:
        page.get_by_role("radiogroup", name=name).get_by_role("radio", name=n, exact=True).click()
    page.get_by_role("button", name="Save and continue").click()
    page.get_by_role("radiogroup", name="Risk and compliance exposure rating").get_by_role("radio", name="3", exact=True).click()
    page.get_by_label("Risk category to add").select_option("data_quality")
    page.get_by_role("button", name="Add risk").click()
    page.get_by_role("button", name="Save and continue").click()

    expect(page.get_by_role("heading", name="Review and evaluate")).to_be_visible()

    # Persistence: a full reload resumes at the same step and shows what was saved in PostgreSQL
    page.reload()
    expect(page.get_by_role("heading", name="Review and evaluate")).to_be_visible()
    expect(page.get_by_text("E2E claims triage").first).to_be_visible()
    detail = api(page, f"/api/initiatives/{initiative_id}")["json"]
    assert detail["financials"]["implementation_cost"] == 100000
    assert detail["scores"]["business_impact"] == 8 and detail["risks"][0]["category"] == "data_quality"
    assert detail["completeness"]["ready_to_evaluate"]

    # Step 6: evaluate -> evaluation page with explanation and history
    page.get_by_role("button", name="Evaluate initiative").click()
    expect(page).to_have_url(re.compile(rf"/initiatives/{initiative_id}$"))
    expect(page.get_by_role("heading", name="Why this recommendation")).to_be_visible()
    run = api(page, f"/api/initiatives/{initiative_id}/evaluations")["json"]["items"][0]
    expect(page.get_by_role("region", name="Recommendation")).to_contain_text(f"{run['score']:.1f}")
    expect(page.get_by_role("region", name="Recommendation")).to_contain_text(run["recommendation"])

    # Edit -> stale -> re-evaluate -> two history rows
    api(page, f"/api/initiatives/{initiative_id}", "PATCH", {"scores": {"customer_value": 9}})
    page.reload()
    expect(page.get_by_text("Inputs or framework settings changed after this evaluation ran")).to_be_visible()
    page.get_by_role("button", name="Re-evaluate").first.click()
    expect(page.get_by_role("button", name="View")).to_have_count(1)            # older run is viewable


# ---- Calculation consistency and risk override in the UI --------------------------------------------

def test_fraud_override_and_financial_consistency(page: Page):
    page.goto(APP + "/initiatives")
    page.get_by_role("link", name="Fraud detection system").click()
    verdict = page.get_by_role("region", name="Recommendation")
    expect(verdict).to_contain_text("Reassess")
    expect(verdict).to_contain_text("The score alone would say Pilot first")
    expect(verdict).to_contain_text("Downgraded to 'Reassess' until these critical risks are mitigated: Regulatory compliance")

    page.get_by_role("link", name="Financials").first.click()
    expect(page.get_by_role("heading", name="Financial intelligence")).to_be_visible()
    expect(page.get_by_text("$570,803").first).to_be_visible()                  # same NPV as the engine test
    page.get_by_role("radio", name="3 years").click()
    expect(page.get_by_text("Over 3 years")).to_be_visible()
    three_year = api(page, f"/api/initiatives/{page.url.split('id=')[1]}/financials/preview", "POST", {"horizon_years": 3})["json"]
    npv_tile = page.get_by_text("NPV", exact=True).first.locator("xpath=ancestor::div[2]")
    expect(npv_tile).to_contain_text(f"${round(three_year['npv']):,}")          # UI shows the 3-year NPV
    expect(page.get_by_text("(beyond horizon)").first).to_be_visible()          # years 4-5 shown, greyed


def test_undefined_metrics_are_not_zero(page: Page):
    created = api(page, "/api/initiatives", "POST", {
        "name": "Zero cost pilot", "business_problem": "Testing undefined metrics.", "proposed_solution": "Free tool trial with no setup cost.",
        "scores": {k: 5 for k in ["business_impact", "financial_return", "technical_feasibility", "customer_value",
                                  "organizational_readiness", "implementation_complexity", "data_readiness", "risk_and_compliance"]},
        "financials": {"implementation_cost": 0, "monthly_operating_cost": 100, "annual_savings": 5000}})["json"]
    page.goto(f"{APP}/financials?id={created['id']}")
    expect(page.get_by_text("Undefined: zero investment")).to_be_visible()
    expect(page.get_by_text("n/a").first).to_be_visible()


# ---- Inventory actions, search, compare --------------------------------------------------------------

def test_inventory_search_sort_duplicate_archive_compare(page: Page):
    page.goto(APP + "/initiatives")
    rows = page.locator("tbody tr")
    expect(rows).to_have_count(8)
    page.get_by_label("Search initiatives", exact=True).fill("fraud")
    expect(rows).to_have_count(1)
    page.get_by_label("Search initiatives", exact=True).fill("")
    expect(rows).to_have_count(8)

    page.get_by_role("button", name="NPV").click()                               # sort by NPV desc
    expect(rows.first).to_contain_text("Fraud detection system")

    page.get_by_role("button", name="More actions for Fraud detection system").click()
    page.get_by_role("menuitem", name="Duplicate").click()
    expect(page.get_by_text("Duplicated Fraud detection system.")).to_be_visible()
    expect(rows).to_have_count(9)

    page.get_by_role("button", name="More actions for Fraud detection system (copy)").click()
    page.get_by_role("menuitem", name="Archive").click()
    expect(rows).to_have_count(8)
    page.get_by_role("radio", name="Archived").click()
    expect(rows).to_have_count(1)
    page.get_by_role("radio", name="Active").click()

    page.get_by_label("Select Automated invoice processing").check()
    page.get_by_label("Select Fraud detection system").check()
    page.get_by_role("button", name=re.compile(r"Compare \(2\)")).click()
    expect(page).to_have_url(re.compile(r"/compare\?ids="))
    table = page.get_by_role("table", name="Comparison matrix")
    expect(table).to_contain_text("Automated invoice processing")
    expect(table).to_contain_text("Downgraded to 'Reassess'")
    expect(table.get_by_text("best").first).to_be_visible()


# ---- Settings validation --------------------------------------------------------------------------------

def test_weights_must_total_100(page: Page):
    page.goto(APP + "/settings")
    page.get_by_label("Business impact weight", exact=True).fill("30")
    expect(page.get_by_text("Total 105% (must equal 100%)")).to_be_visible()
    expect(page.get_by_role("button", name="Save weights")).to_be_disabled()
    page.get_by_label("Financial return weight", exact=True).fill("15")
    page.get_by_role("button", name="Save weights").click()
    expect(page.get_by_text("Weights saved.")).to_be_visible()
    assert api(page, "/api/settings")["json"]["criteria"][0]["weight"] == 30


# ---- Demo isolation and reset -----------------------------------------------------------------------------

def test_visitors_are_isolated_and_reset_restores(browser: Browser, page: Page):
    api(page, "/api/initiatives", "POST", {"name": "Only in workspace A", "business_problem": "Isolation check problem.",
                                           "proposed_solution": "Isolation check solution."})
    other = browser.new_context(bypass_csp=True).new_page()
    other.goto(APP + "/initiatives")
    other.wait_for_function("localStorage.getItem('aigraveyard.workspace-token') !== null")
    expect(other.locator("tbody tr")).to_have_count(8)
    expect(other.get_by_text("Only in workspace A")).to_have_count(0)
    other.context.close()

    page.goto(APP + "/initiatives")
    expect(page.get_by_text("Only in workspace A")).to_be_visible()
    page.get_by_role("button", name="Reset demo").click()
    page.get_by_role("button", name="Reset demo").last.click()
    expect(page.get_by_text("Demo reset to the original eight sample initiatives.")).to_be_visible()
    page.goto(APP + "/initiatives")
    expect(page.locator("tbody tr")).to_have_count(8)
    expect(page.get_by_text("Only in workspace A")).to_have_count(0)


# ---- Error handling ------------------------------------------------------------------------------------------

def test_unknown_initiative_shows_clear_error(page: Page):
    page.goto(APP + "/initiatives/00000000-0000-0000-0000-000000000000")
    expect(page.get_by_text("This initiative does not exist in your workspace.")).to_be_visible()


def test_api_failure_shows_error_state(page: Page):
    page.route("**/api/portfolio/summary", lambda r: r.fulfill(status=500, body="{}", content_type="application/json"))
    page.goto(APP + "/")
    expect(page.get_by_role("alert").filter(has_text="could not complete")).to_contain_text("The server could not complete this request")
    expect(page.get_by_role("button", name="Try again")).to_be_visible()


# ---- Responsive layouts -------------------------------------------------------------------------------------------

@pytest.mark.parametrize("width", [390, 768, 1024, 1440])
def test_no_horizontal_overflow(browser: Browser, width: int):
    ctx = browser.new_context(viewport={"width": width, "height": 900}, bypass_csp=True)
    pg = ctx.new_page()
    pg.goto(APP + "/")
    pg.wait_for_function("localStorage.getItem('aigraveyard.workspace-token') !== null")
    first = api(pg, "/api/initiatives?q=fraud")["json"]["items"][0]["id"]
    for path in ["/", "/initiatives", f"/initiatives/{first}", f"/financials?id={first}", "/compare", "/settings",
                 "/methodology", "/initiatives/new"]:
        pg.goto(APP + path)
        settle(pg)
        pg.wait_for_timeout(300)
        scroll = pg.evaluate("document.documentElement.scrollWidth")
        assert scroll <= width, f"{path} overflows at {width}px ({scroll}px)"
    ctx.close()


# ---- Reports, assumption check, assistant --------------------------------------------------------------

def test_pdf_and_csv_downloads(page: Page):
    page.goto(APP + "/initiatives")
    page.get_by_role("link", name="Fraud detection system").click()
    with page.expect_download() as dl:
        page.get_by_role("button", name="Report PDF").click()
    pdf = dl.value
    assert pdf.suggested_filename.endswith(".pdf")
    assert pathlib.Path(pdf.path()).read_bytes()[:5] == b"%PDF-"
    with page.expect_download() as dl:
        page.get_by_role("button", name="CSV").click()
    assert "section,metric" in pathlib.Path(dl.value.path()).read_text()
    page.goto(APP + "/")
    with page.expect_download() as dl:
        page.get_by_role("button", name="Portfolio PDF").click()
    assert pathlib.Path(dl.value.path()).read_bytes()[:5] == b"%PDF-"


def test_assumption_check_is_rule_based(page: Page):
    page.goto(APP + "/initiatives")
    page.get_by_role("link", name="Fraud detection system").click()
    expect(page.get_by_text("Rule-based, not AI")).to_be_visible()
    expect(page.get_by_text("Adoption is set to 100%")).to_be_visible()


def test_assistant_flow_labels_and_flags_figures(page: Page):
    if not api(page, "/api/assistant/status")["json"]["enabled"]:
        page.goto(APP + "/assistant")
        expect(page.get_by_text("The AI assistant is not configured on this server.")).to_be_visible()
        pytest.skip("Assistant disabled on this server; disabled state verified instead.")
    page.goto(APP + "/assistant")
    page.get_by_label("What should the assistant do?").select_option("explain_evaluation")
    page.get_by_label("Initiative", exact=True).select_option(label="Fraud detection system")
    page.get_by_role("button", name="Generate suggestion").click()
    answer = page.get_by_role("region", name="AI-generated suggestion")
    expect(answer).to_contain_text("AI-generated suggestion")
    expect(answer).to_contain_text("$570,803")
    expect(answer).to_contain_text("Figures not found in AIgraveyard's results: $9,999,999")


# ---- Accessibility -------------------------------------------------------------------------------------------

AXE = pathlib.Path(__file__).resolve().parents[1] / "frontend" / "node_modules" / "axe-core" / "axe.min.js"


@pytest.mark.parametrize("theme", ["light", "dark"])
def test_no_axe_violations(browser: Browser, theme: str):
    if not AXE.exists():
        pytest.skip("axe-core not installed (npm ci in frontend/).")
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, bypass_csp=True)
    pg = ctx.new_page()
    pg.goto(APP + "/")
    pg.evaluate(f"localStorage.setItem('aigraveyard.theme', '{theme}')")
    pg.wait_for_function("localStorage.getItem('aigraveyard.workspace-token') !== null")
    items = api(pg, "/api/initiatives?page_size=100")["json"]["items"]
    fid = next(i["id"] for i in items if i["name"] == "Fraud detection system")
    paths = ["/", "/initiatives", "/initiatives/new", f"/initiatives/{fid}", f"/initiatives/{fid}/edit?step=5",
             f"/financials?id={fid}", f"/compare?ids={','.join(i['id'] for i in items[:3])}", "/settings",
             "/methodology", "/assistant"]
    problems = []
    for path in paths:
        pg.goto(APP + path)
        settle(pg)
        pg.wait_for_timeout(400)
        pg.add_script_tag(path=str(AXE))
        res = pg.evaluate("axe.run(document, {runOnly: {type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','best-practice']}})")
        problems += [f"{path}: {v['id']} ({v['impact']}) x{len(v['nodes'])}" for v in res["violations"]]
    ctx.close()
    assert not problems, "\n".join(problems)
