# Wireframes (low fidelity)

Design direction: a calm, information-dense "analyst workbench" rather than a neon AI dashboard.
- Neutral slate surfaces, one accent colour (deep teal) and semantic colours only for recommendation status
- Inter or IBM Plex Sans for text, tabular numerals for all figures
- Every number has a tooltip ("What is NPV?") and a "Show calculation" link

## 1. App shell

```
┌──────────────┬──────────────────────────────────────────────────────────────┐
│ ▣ AIgraveyard│  Northbridge Meridian Group  [SAMPLE DATA]      ☾  ⓘ  Account │
│              ├──────────────────────────────────────────────────────────────┤
│ ▸ Dashboard  │                                                              │
│ ▸ Initiatives│                     (page content)                           │
│ ▸ Prioritize │                                                              │
│ ▸ Risks      │                                                              │
│ ▸ Reports    │                                                              │
│ ─────────    │                                                              │
│ ▸ Settings   │                                                              │
│   weights    │                                                              │
│   thresholds │                                                              │
└──────────────┴──────────────────────────────────────────────────────────────┘
```

## 2. Executive dashboard

```
┌ Initiatives ┐┌ Total impl. cost ┐┌ Annual net benefit ┐┌ Portfolio ROI ┐┌ Avg risk ┐
│     8       ││   $1.57M          ││   $…               ││   …%          ││ 10.6/25  │
└─────────────┘└──────────────────┘└────────────────────┘└───────────────┘└──────────┘
┌ Recommendation mix ─────────────┐┌ Business value vs technical feasibility ──────┐
│ Pursue        ■ 1               ││  value ▲         ● Fraud (Reassess)          │
│ Pilot first   ■ 1               ││        │   ● Invoice                         │
│ Reassess      ■■■■ 4            ││        │         ● Support                   │
│ Do not pursue ■■ 2              ││        └──────────────────────────▶ feasib.  │
└─────────────────────────────────┘└───────────────────────────────────────────────┘
┌ Top ranked ──────────────────────────────────┐┌ Investment by department ───────┐
│ # Initiative          Score  NPV   Rec.      ││ Finance      ████████           │
│ 1 Invoice processing  78.3   247k  Pursue    ││ Risk & Comp. ██████████         │
│ 2 Fraud detection     71.1   571k  Reassess⚠ ││ …                               │
└──────────────────────────────────────────────┘└─────────────────────────────────┘
```
(Tiles are populated from the API. The figures shown are placeholders, apart from where they match the sample-data output.)

## 3. Initiative detail (tabs)

```
Fraud detection system   [SAMPLE]  Risk & Compliance · Under review       [Evaluate] [Export ▾]
┌ Overview │ Scorecard │ Financials │ Risks │ Scenarios │ History ┐
│                                                                  │
│  RECOMMENDATION:  REASSESS   (score band: Pilot first)           │
│  Why:                                                            │
│   • Weighted score 71.1/100 falls in the 'Pilot first' band…     │
│   • NPV is positive (570,803) at 10% over 5 years.               │
│   • Unresolved critical risk: Regulatory compliance.             │
│  Override: Downgraded to 'Reassess' until mitigated.             │
└──────────────────────────────────────────────────────────────────┘
```

**Scorecard tab:** one row per criterion with a 1–10 slider, its weight, a flipped-value badge where relevant, and a horizontal bar showing points earned out of points possible. The total updates live.

**Financials tab:** an assumptions form on the left and results on the right (ROI, NPV, IRR, payback, break-even), plus a cumulative cash-flow chart with a zero line. A collapsible "Formula" block under each metric. Undefined metrics show "n/a" and their reason.

**Risks tab:** a 5×5 heat-map grid (probability × impact) with risk chips placed in cells. Below it, a table: category, P, I, severity, level, status, suggested mitigation.

## 4. Settings → Weights

```
Criterion                  Weight
Business impact            [ 25 ]%
Financial return           [ 20 ]%
…                                         Total: 100% ✓   (turns red with message if ≠ 100)
[Reset to defaults]                       [Save as new set]  [Save]
```
