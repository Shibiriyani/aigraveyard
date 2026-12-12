"""
Executive reports (PDF) and data exports (CSV).

Accuracy rule: every figure is read from the SAVED evaluation snapshot (`evaluation_runs.result_snapshot`)
produced by the tested engine. Nothing is recalculated for the report, except the scenario table,
which is computed by the same engine at export time and labelled as such. Tests parse the PDF and
CSV output and compare them with the API.
"""

from __future__ import annotations

import csv
import io
from datetime import datetime, timezone
from typing import Optional

from reportlab.graphics.charts.barcharts import VerticalBarChart
from reportlab.graphics.shapes import Drawing, Line, String
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (KeepTogether, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table,
                                TableStyle)
from sqlalchemy.orm import Session

from app.db.models import EvaluationRun, Initiative, Organization, Report
from app.errors import Unprocessable
from app.services import initiatives as svc
from app.services import portfolio, scenarios

INK = colors.HexColor("#101828")
INK2 = colors.HexColor("#475467")
INK3 = colors.HexColor("#5d6679")
RULE = colors.HexColor("#e4e7ec")
SOFT = colors.HexColor("#eeeefe")
BLUE = colors.HexColor("#4644ee")  # indigo: net inflow years
CORAL = colors.HexColor("#e4572e")  # coral: net outflow years
NEG = colors.HexColor("#c4320a")

NA = "n/a"


# ---- Formatting (one place, so PDF and CSV readers see consistent rounding) ----------------------

def money(v: Optional[float]) -> str:
    if v is None:
        return NA
    return f"{'-' if v < 0 else ''}${abs(v):,.0f}"


def pct(v: Optional[float], digits: int = 1) -> str:
    return NA if v is None else f"{v * 100:.{digits}f}%"


def yrs(v: Optional[float]) -> str:
    return NA if v is None else f"{v:.1f} years"


def stamp(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%B %d, %Y %H:%M UTC")


# ---- PDF building blocks ------------------------------------------------------------------------

_base = getSampleStyleSheet()
S = {
    "title": ParagraphStyle("t", parent=_base["Title"], fontName="Times-Roman", fontSize=24, leading=28, alignment=TA_LEFT, textColor=INK, spaceAfter=4),
    "subtitle": ParagraphStyle("st", parent=_base["Normal"], fontSize=10, textColor=INK3, spaceAfter=12),
    "h2": ParagraphStyle("h2", parent=_base["Heading2"], fontName="Times-Roman", fontSize=15, leading=19, textColor=INK, spaceBefore=12, spaceAfter=6),
    "body": ParagraphStyle("b", parent=_base["Normal"], fontSize=9.5, leading=13.5, textColor=INK),
    "muted": ParagraphStyle("m", parent=_base["Normal"], fontSize=8.5, leading=12, textColor=INK2),
    "verdict": ParagraphStyle("v", parent=_base["Normal"], fontName="Times-Roman", fontSize=22, leading=26, textColor=INK),
    "cell": ParagraphStyle("c", parent=_base["Normal"], fontSize=8.5, leading=11, textColor=INK),
    "notice": ParagraphStyle("n", parent=_base["Normal"], fontSize=8.5, leading=11.5, textColor=INK, backColor=SOFT, borderPadding=6, spaceAfter=10),
}


def P(text: str, style: str = "body") -> Paragraph:
    return Paragraph(text, S[style])


def esc(text: Optional[str]) -> str:
    """Escape user-provided text before it goes into ReportLab's mini-markup."""
    return (text or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def table(rows: list[list], widths: list[float], header: bool = True, align_right_from: int = 1) -> Table:
    data = [[c if isinstance(c, Paragraph) else Paragraph(esc(str(c)), S["cell"]) for c in r] for r in rows]
    t = Table(data, colWidths=widths, repeatRows=1 if header else 0)
    style = [
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, RULE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4),
    ]
    if header:
        style += [("BACKGROUND", (0, 0), (-1, 0), SOFT), ("LINEBELOW", (0, 0), (-1, 0), 0.8, INK3)]
    t.setStyle(TableStyle(style))
    return t


def kv(rows: list[tuple[str, str]], widths=(2.2 * inch, 4.6 * inch)) -> Table:
    return table([[k, v] for k, v in rows], list(widths), header=False)


def cash_flow_chart(cash_flows: list[float]) -> Drawing:
    d = Drawing(6.8 * inch, 1.9 * inch)
    c = VerticalBarChart()
    c.x, c.y, c.width, c.height = 50, 22, 6.8 * inch - 70, 1.9 * inch - 40
    c.data = [cash_flows]
    c.categoryAxis.categoryNames = [f"Y{i}" for i in range(len(cash_flows))]
    c.categoryAxis.labels.fontSize = 7
    lo, hi = min(cash_flows + [0]), max(cash_flows + [0])
    pad = (hi - lo) * 0.1 or 1
    c.valueAxis.valueMin, c.valueAxis.valueMax = lo - pad, hi + pad
    c.valueAxis.labels.fontSize = 7
    c.valueAxis.labelTextFormat = lambda v: f"${v / 1000:,.0f}k"
    c.bars[0].fillColor = BLUE
    c.bars[0].strokeColor = None
    for i, v in enumerate(cash_flows):
        if v < 0:
            c.bars[(0, i)].fillColor = CORAL
    d.add(c)
    y0 = c.y + c.height * (0 - c.valueAxis.valueMin) / (c.valueAxis.valueMax - c.valueAxis.valueMin)
    d.add(Line(c.x, y0, c.x + c.width, y0, strokeColor=INK3, strokeWidth=0.6))
    d.add(String(c.x, 6, "Net cash flow by year (year 0 = investment)", fontSize=7, fillColor=INK3))
    return d


class _Doc:
    def __init__(self, title: str, is_sample: bool):
        self.buf = io.BytesIO()
        self.title, self.is_sample = title, is_sample
        self.doc = SimpleDocTemplate(self.buf, pagesize=LETTER, leftMargin=0.8 * inch, rightMargin=0.8 * inch,
                                     topMargin=0.75 * inch, bottomMargin=0.75 * inch, title=title,
                                     author="AIgraveyard", subject="AI investment evaluation report")

    def _decorate(self, canvas, doc):
        canvas.saveState()
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(INK3)
        canvas.drawString(0.8 * inch, 0.45 * inch, "AIgraveyard · AI Investment & Opportunity Intelligence")
        canvas.drawRightString(LETTER[0] - 0.8 * inch, 0.45 * inch, f"Page {doc.page}")
        if self.is_sample:
            canvas.drawCentredString(LETTER[0] / 2, LETTER[1] - 0.45 * inch,
                                     "FICTIONAL SAMPLE DATA - not a real company or real results")
        canvas.restoreState()

    def build(self, story) -> bytes:
        self.doc.build(story, onFirstPage=self._decorate, onLaterPages=self._decorate)
        return self.buf.getvalue()


def _record(s: Session, org: Organization, kind: str, fmt: str, initiative: Optional[Initiative] = None,
            run: Optional[EvaluationRun] = None) -> None:
    """Audit trail: reports are generated on demand (not stored), but each export is logged."""
    s.add(Report(organization_id=org.id, initiative_id=initiative.id if initiative else None,
                 evaluation_run_id=run.id if run else None, format=fmt,
                 storage_path=f"on-demand:{kind}", generated_at=datetime.now(timezone.utc)))
    s.flush()


def _latest_run(s: Session, ini: Initiative) -> EvaluationRun:
    run = svc.latest_base_run(s, ini)
    if run is None or not run.result_snapshot:
        raise Unprocessable("Evaluate this initiative before exporting a report.")
    return run


# ---- Initiative report ---------------------------------------------------------------------------

def initiative_pdf(s: Session, org: Organization, ini: Initiative) -> bytes:
    run = _latest_run(s, ini)
    r = run.result_snapshot
    f, rec, score, risks = r["financials"], r["recommendation"], r["score"], r["risks"]
    inp = f["inputs"]
    from app.services import settings as settings_svc
    stale = svc.is_stale(run, ini, settings_svc.load(s, org).updated_at)
    now = datetime.now(timezone.utc)

    story = [
        P("Initiative evaluation report", "subtitle"),
        P(esc(ini.name), "title"),
        P(f"{esc(ini.department.name if ini.department else 'No department')} &nbsp;|&nbsp; Status: {esc(ini.status)}"
          f" &nbsp;|&nbsp; Evaluated {stamp(run.run_at)} &nbsp;|&nbsp; Generated {stamp(now)}", "muted"),
        Spacer(1, 8),
    ]
    if ini.is_sample:
        story.append(P("<b>Fictional sample data.</b> This initiative and its organization were invented to demonstrate "
                       "AIgraveyard. The figures do not describe a real company or real results.", "notice"))
    if stale:
        story.append(P("<b>Note:</b> inputs or framework settings changed after this evaluation ran. This report "
                       "reflects the evaluation as saved; re-evaluate in the app to update it.", "notice"))

    # Executive summary
    story += [P("Executive summary", "h2"),
              P(f"Recommendation: <b>{rec['status']}</b>", "verdict"), Spacer(1, 4),
              P(f"Weighted opportunity score <b>{score['total']:.1f} / 100</b>. "
                f"Over {inp['horizon_years']} years at a {pct(inp['discount_rate'])} discount rate the initiative has an NPV of "
                f"<b>{money(f['npv'])}</b>, ROI of <b>{pct(f['roi'])}</b>, IRR of <b>{pct(f['irr'])}</b> and a payback period of "
                f"<b>{yrs(f['payback_years'])}</b>."
                + (" The financial evaluation is <b>incomplete</b>: " + esc(f["notes"][0]) if not f["complete"] else "")),
              ]
    if rec["base_status"] != rec["status"]:
        story.append(P(f"The score alone places it in the <b>{rec['base_status']}</b> band; a guardrail lowered the recommendation.", "body"))

    # Overview
    story += [P("Initiative overview", "h2"), kv([
        ("Business problem", esc(ini.business_problem)), ("Proposed AI solution", esc(ini.proposed_solution)),
        ("Existing process", esc(ini.existing_process) or NA), ("Expected benefits", esc(ini.expected_benefits) or NA),
        ("Required technologies", esc(", ".join(sorted(t.technology.name for t in ini.technologies))) or NA),
        ("Timeline", f"{ini.timeline_months} months" if ini.timeline_months else NA),
        ("Data availability", esc(ini.data_availability) or NA),
        ("Regulatory and privacy", esc(ini.regulatory_considerations) or NA),
        ("Project owner", esc(ini.owner_name) or NA),
    ])]

    # Rationale
    story += [P("Recommendation rationale", "h2")]
    story += [P(f"{i}. {esc(x)}") for i, x in enumerate(rec["reasons"], 1)]
    for o in rec["overrides"]:
        story.append(P(f"<b>Override:</b> {esc(o)}"))
    th = r["settings"]["thresholds"]
    story.append(P(f"Thresholds at evaluation: Pursue &ge; {th['pursue']:g}, Pilot first &ge; {th['pilot']:g}, "
                   f"Reassess &ge; {th['reassess']:g}.", "muted"))
    if r.get("strengths") or r.get("weaknesses"):
        story.append(Spacer(1, 4))
        story.append(table([["Strengths", "Weaknesses"],
                            [P("<br/>".join(esc(x) for x in r["strengths"]) or "None stand out.", "cell"),
                             P("<br/>".join(esc(x) for x in r["weaknesses"]) or "None stand out.", "cell")]],
                           [3.4 * inch, 3.4 * inch]))

    # Financials
    story += [P("Financial analysis", "h2"), kv([
        ("ROI", pct(f["roi"])), ("NPV", money(f["npv"])), ("IRR", pct(f["irr"])),
        ("Payback period", yrs(f["payback_years"])), ("Discounted payback", yrs(f["discounted_payback_years"])),
        ("Implementation cost", money(inp["implementation_cost"])),
        ("Annual operating cost", money(f["annual_operating_cost"])),
        ("Annual benefit (at adoption)", money(f["annual_gross_benefit"])),
        ("Annual net benefit", money(f["annual_net_benefit"])),
        ("Break-even annual net benefit", money(f["break_even_annual_net_benefit"])),
        ("Break-even adoption rate", pct(f["break_even_adoption_rate"]) if (f["break_even_adoption_rate"] or 0) <= 1 or f["break_even_adoption_rate"] is None else f"{pct(f['break_even_adoption_rate'])} (not reachable)"),
    ])]
    if f["notes"]:
        story.append(P("<br/>".join("Note: " + esc(n) for n in f["notes"]), "muted"))
    story.append(Spacer(1, 6))
    story.append(cash_flow_chart(f["cash_flows"]))
    rows = [["Year", "Live", "Benefits", "Operating costs", "Net cash flow", "Cumulative", "Present value"],
            ["0", "-", "-", "-", money(-inp["implementation_cost"]), money(-inp["implementation_cost"]), money(-inp["implementation_cost"])]]
    for y in f["projection"][: inp["horizon_years"]]:
        rows.append([str(y["year"]), pct(y["live_fraction"], 0), money(y["benefits"]), money(y["operating_costs"]),
                     money(y["net_cash_flow"]), money(y["cumulative_cash_flow"]), money(y["present_value"])])
    story += [Spacer(1, 4), P("Financial projections", "h2"),
              table(rows, [0.45 * inch, 0.55 * inch, 1.05 * inch, 1.15 * inch, 1.1 * inch, 1.1 * inch, 1.1 * inch])]

    # Scorecard
    rows = [["Criterion", "Rating", "Weight", "Points", "Explanation"]]
    for c in score["contributions"]:
        rows.append([c["name"], f"{c['favourable_score']:g}/10" + (" (flipped)" if c["direction"] == "lower_is_better" else ""),
                     f"{c['weight']:g}%", f"{c['points']:.2f}", c["explanation"]])
    rows.append(["Weighted score", "", "100%", f"{score['total']:.2f}", ""])
    story += [PageBreak(), P("Weighted evaluation scorecard", "h2"),
              table(rows, [1.4 * inch, 0.75 * inch, 0.55 * inch, 0.55 * inch, 3.55 * inch])]

    # Risks
    story.append(P("Risk assessment", "h2"))
    if risks["risks"]:
        rows = [["Risk", "P x I", "Level", "Status", "Mitigation"]]
        for x in risks["risks"]:
            rows.append([x["name"], f"{x['probability']} x {x['impact']} = {x['severity']}", x["level"], x["status"],
                         x["notes"] or f"Suggested: {x['suggested_mitigation']}"])
        story.append(table(rows, [1.4 * inch, 0.8 * inch, 0.65 * inch, 0.75 * inch, 3.2 * inch]))
        story.append(P(f"Average severity {risks['average_severity']:.1f} of 25. Unresolved critical risks: "
                       f"{', '.join(risks['unresolved_critical']) or 'none'}.", "muted"))
    else:
        story.append(P("No risks were recorded for this evaluation."))

    # Scenarios (live)
    sc_items = scenarios.list_with_results(s, org, ini)
    rows = [["Scenario", "NPV", "ROI", "IRR", "Payback", "Recommendation"]]
    for x in sc_items:
        res = x["result"]
        rows.append([x["name"]] + ([money(res["npv"]), pct(res["roi"]), pct(res["irr"]), yrs(res["payback_years"]),
                                     res["recommendation"]] if res else ["-", "-", "-", "-", "; ".join(x["error"] or [])]))
    story += [KeepTogether([P("Scenario comparison", "h2"), table(rows, [1.6 * inch, 1.05 * inch, 0.8 * inch, 0.8 * inch, 0.95 * inch, 1.6 * inch]),
              P("Scenarios are calculated by the same engine at the time of export, using current scores and settings.", "muted")])]

    # Assumptions & limitations
    story += [P("Key assumptions", "h2")] + [P(f"&bull; {esc(a)}") for a in r["key_assumptions"]]
    if inp.get("assumption_notes"):
        story.append(P(f"Notes from the evaluator: {esc(inp['assumption_notes'])}", "muted"))
    story += [P("Limitations", "h2")] + [P(f"&bull; {x}") for x in LIMITATIONS]
    story += [Spacer(1, 8), P(f"Evaluation id {run.id} &nbsp;|&nbsp; engine {run.engine_version} &nbsp;|&nbsp; scenario: "
                              f"{esc(run.scenario_name)}. All figures are deterministic engine output; this report contains no AI-generated text.", "muted")]

    _record(s, org, "initiative", "pdf", ini, run)
    return _Doc(f"AIgraveyard report: {ini.name}", ini.is_sample).build(story)


LIMITATIONS = [
    "Benefit and cost estimates are provided by people; the model cannot verify that they are realistic.",
    "Annual periods with end-of-year discounting; no taxes, depreciation, inflation or terminal value; single currency.",
    "Benefits are flat once live; there is no gradual adoption curve.",
    "Scorecard ratings are human judgements. Default weights and thresholds are this tool's choices, not an industry standard.",
]


# ---- Portfolio report ------------------------------------------------------------------------------

def portfolio_pdf(s: Session, org: Organization) -> bytes:
    data = portfolio.summary(s, org)
    if data["evaluated_initiatives"] == 0:
        raise Unprocessable("Evaluate at least one initiative before exporting a portfolio report.")
    now = datetime.now(timezone.utc)
    rows = _portfolio_rows(s, org)
    story = [P("Portfolio report", "subtitle"), P(esc(org.name), "title"),
             P(f"Generated {stamp(now)} &nbsp;|&nbsp; {data['evaluated_initiatives']} of {data['total_initiatives']} active initiatives evaluated", "muted"),
             Spacer(1, 8)]
    if org.is_sample:
        story.append(P("<b>Fictional sample data.</b> The organization and initiatives are invented for demonstration.", "notice"))
    dist = ", ".join(f"{d['status']}: {d['count']}" for d in data["recommendation_distribution"])
    story += [P("Executive summary", "h2"),
              P(f"The portfolio requires <b>{money(data['total_investment'])}</b> of implementation investment for "
                f"<b>{money(data['annual_benefit'])}</b> of annual benefits, less <b>{money(data['annual_operating_cost'])}</b> a year to operate. "
                f"Portfolio ROI is <b>{pct(data['portfolio_roi'])}</b> and combined NPV <b>{money(data['portfolio_npv'])}</b> over "
                f"each initiative's horizon ({', '.join(str(h) for h in data['horizons_years'])} years). "
                f"Average opportunity score {data['average_score']:.1f} / 100. Recommendations: {dist}. "
                f"{len(data['high_risk'])} initiative(s) carry an unresolved high or critical risk."),
              P("Portfolio ROI is calculated from totals: (sum of net benefits - sum of investments) / sum of investments, "
                "not by averaging individual ROI percentages.", "muted")]
    if data["stale_evaluations"] or data["incomplete_financials"] or data["not_evaluated"]:
        story.append(P(f"Data quality: {data['stale_evaluations']} stale evaluation(s), {data['incomplete_financials']} with "
                       f"incomplete financials, {data['not_evaluated']} not evaluated (excluded from totals).", "muted"))

    t = [["#", "Initiative", "Dept.", "Score", "Investment", "NPV", "ROI", "Payback", "Risk", "Verdict"]]
    for i, x in enumerate(rows, 1):
        t.append([str(i), x["initiative"], x["department"] or "", f"{x['score']:.1f}", money(x["investment"]), money(x["npv"]),
                  pct(x["roi"], 0), yrs(x["payback_years"]), x["highest_open_risk"], x["recommendation"]])
    story += [P("Ranked initiatives", "h2"),
              table(t, [0.25 * inch, 1.3 * inch, 0.8 * inch, 0.45 * inch, 0.75 * inch, 0.75 * inch, 0.5 * inch, 0.6 * inch, 0.6 * inch, 0.85 * inch])]

    dep = [["Department", "Investment", "Share"]]
    for d in data["investment_by_department"]:
        dep.append([d["department"], money(d["investment"]), pct(d["investment"] / data["total_investment"], 0) if data["total_investment"] else NA])
    story += [P("Investment by department", "h2"), table(dep, [2.6 * inch, 1.5 * inch, 1.0 * inch])]

    story.append(P("High-risk initiatives", "h2"))
    story += [P(f"&bull; {esc(h['name'])}: {h['risk_level']}") for h in data["high_risk"]] or [P("None.")]

    story.append(P("Recommendation rationale by initiative", "h2"))
    for x in rows:
        story.append(KeepTogether([P(f"<b>{esc(x['initiative'])}</b>: {x['recommendation']}"),
                                   P(esc(x["rationale"]), "muted"), Spacer(1, 4)]))
    story += [P("Limitations", "h2")] + [P(f"&bull; {x}") for x in LIMITATIONS]
    story.append(P("All figures are deterministic engine output from each initiative's latest saved base-case evaluation. "
                   "This report contains no AI-generated text.", "muted"))
    _record(s, org, "portfolio", "pdf")
    return _Doc(f"AIgraveyard portfolio report: {org.name}", org.is_sample).build(story)


# ---- CSV -----------------------------------------------------------------------------------------------

def _portfolio_rows(s: Session, org: Organization) -> list[dict]:
    from app.services import settings as settings_svc
    ws = settings_svc.load(s, org)
    out = []
    for ini, run, rec, dep in portfolio._rows(s, org):
        if run is None:
            continue
        res = run.result_snapshot or {}
        reasons = res.get("recommendation", {})
        out.append({
            "initiative": ini.name, "department": dep, "status": ini.status, "is_sample": ini.is_sample,
            "evaluated_at": run.run_at.isoformat(), "engine_version": run.engine_version,
            "stale": svc.is_stale(run, ini, ws.updated_at), "score": float(run.weighted_score), "recommendation": rec,
            "investment": float(run.implementation_cost or 0), "annual_benefit": float(run.annual_benefit or 0),
            "annual_operating_cost": float(run.annual_operating_cost or 0),
            "total_net_benefit": float(run.total_net_benefit or 0), "horizon_years": run.horizon_years,
            "npv": None if run.npv is None else float(run.npv), "roi": None if run.roi is None else float(run.roi),
            "irr": None if run.irr is None else float(run.irr),
            "payback_years": None if run.payback_years is None else float(run.payback_years),
            "highest_open_risk": run.max_risk_level, "financials_complete": run.financials_complete,
            "rationale": " ".join(reasons.get("reasons", []) + reasons.get("overrides", [])),
        })
    return sorted(out, key=lambda x: -x["score"])


def _csv(rows: list[dict], columns: list[str]) -> str:
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=columns, extrasaction="ignore", lineterminator="\n")
    w.writeheader()
    for r in rows:
        # Blank (not 0) for undefined metrics; guard against spreadsheet formula injection.
        w.writerow({k: _safe_cell(r.get(k)) for k in columns})
    return buf.getvalue()


def _safe_cell(v):
    if v is None:
        return ""
    if isinstance(v, str) and v[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + v
    return v


PORTFOLIO_COLUMNS = ["initiative", "department", "status", "is_sample", "evaluated_at", "engine_version", "stale",
                     "score", "recommendation", "investment", "annual_benefit", "annual_operating_cost",
                     "total_net_benefit", "horizon_years", "npv", "roi", "irr", "payback_years", "highest_open_risk",
                     "financials_complete", "rationale"]


def portfolio_csv(s: Session, org: Organization) -> str:
    rows = _portfolio_rows(s, org)
    if not rows:
        raise Unprocessable("Evaluate at least one initiative before exporting.")
    _record(s, org, "portfolio", "csv")
    return _csv(rows, PORTFOLIO_COLUMNS)


def initiative_csv(s: Session, org: Organization, ini: Initiative) -> str:
    """Long format: one row per value, so metrics, projections and scorecard share one file."""
    run = _latest_run(s, ini)
    r = run.result_snapshot
    f = r["financials"]
    base = {"initiative": ini.name, "evaluated_at": run.run_at.isoformat(), "engine_version": run.engine_version,
            "is_sample": ini.is_sample}
    rows = []

    def add(section, metric, value, unit="", year=""):
        rows.append({**base, "section": section, "metric": metric, "year": year, "value": value, "unit": unit})

    add("summary", "recommendation", r["recommendation"]["status"])
    add("summary", "weighted_score", r["score"]["total"], "points of 100")
    for k, u in [("npv", "USD"), ("roi", "ratio"), ("irr", "ratio"), ("payback_years", "years"),
                 ("discounted_payback_years", "years"), ("annual_gross_benefit", "USD"), ("annual_operating_cost", "USD"),
                 ("annual_net_benefit", "USD"), ("total_net_benefit", "USD"), ("break_even_annual_net_benefit", "USD"),
                 ("break_even_adoption_rate", "ratio")]:
        add("financials", k, f[k], u)
    add("financials", "complete", f["complete"])
    for k, v in f["inputs"].items():
        add("assumptions", k, v)
    add("projection", "net_cash_flow", -f["inputs"]["implementation_cost"], "USD", 0)
    for y in f["projection"][: f["inputs"]["horizon_years"]]:
        for k in ("benefits", "operating_costs", "net_cash_flow", "cumulative_cash_flow", "present_value"):
            add("projection", k, y[k], "USD", y["year"])
    for c in r["score"]["contributions"]:
        add("scorecard", f"{c['key']}.rating", c["favourable_score"], "1-10 favourable")
        add("scorecard", f"{c['key']}.weight", c["weight"], "percent")
        add("scorecard", f"{c['key']}.points", c["points"], "points")
    for x in r["risks"]["risks"]:
        add("risks", f"{x['category']}.severity", x["severity"], f"{x['level']}, {x['status']}")
    _record(s, org, "initiative", "csv", ini, run)
    return _csv(rows, ["initiative", "evaluated_at", "engine_version", "is_sample", "section", "metric", "year", "value", "unit"])
