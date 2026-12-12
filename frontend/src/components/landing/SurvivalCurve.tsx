"use client";

import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { LifeLine, lifeLineCaption } from "@/components/LifeLine";
import { cx, RiskBadge, Segmented, VerdictMark } from "@/components/ui";
import { money } from "@/lib/format";
import type { Recommendation, RiskLevel } from "@/lib/types";

export type Sample = { name: string; verdict: Recommendation; score: number; npv: number; payback: number | null; risk: RiskLevel; why: string };

// The engine's results (engine 0.2.0, base case, 5-year horizon) for the demo's fictional sample portfolio.
// Verdict bands: Pursue ≥ 75, Pilot first ≥ 60, Reassess ≥ 40.
export const SAMPLE: Sample[] = [
  { name: "Automated invoice processing", verdict: "Pursue", score: 78.3, npv: 247097, payback: 1.24, risk: "Medium",
    why: "Scores 78.3, in the Pursue band, with a positive NPV and no unresolved critical risk." },
  { name: "AI customer support assistant", verdict: "Pilot first", score: 70.0, npv: 294335, payback: 1.66, risk: "High",
    why: "Scores 70.0, in the Pilot first band: strong returns, but a high risk to test on a small scale first." },
  { name: "Fraud detection system", verdict: "Reassess", score: 71.1, npv: 570803, payback: 1.77, risk: "Critical",
    why: "The score alone says Pilot first, and its NPV is the portfolio's highest, but an unresolved critical compliance risk caps it at Reassess." },
  { name: "Supply chain optimization", verdict: "Reassess", score: 56.7, npv: 53909, payback: 3.49, risk: "High",
    why: "Scores 56.7, in the Reassess band. It pays back, but only in its fourth year." },
  { name: "Intelligent document processing", verdict: "Reassess", score: 54.4, npv: 5135, payback: 3.73, risk: "Medium",
    why: "Scores 54.4, in the Reassess band. An NPV of about $5k leaves almost no margin for error." },
  { name: "Employee knowledge assistant", verdict: "Reassess", score: 44.4, npv: -140927, payback: null, risk: "High",
    why: "Scores 44.4, just inside the Reassess band, and never pays back over five years." },
  { name: "Customer sentiment analysis", verdict: "Do not pursue", score: 39.4, npv: -30601, payback: null, risk: "Medium",
    why: "Scores 39.4, below the Reassess threshold of 40, with a negative NPV." },
  { name: "AI-powered financial forecasting", verdict: "Do not pursue", score: 34.4, npv: -210000, payback: null, risk: "High",
    why: "Scores 34.4, the lowest in the portfolio, and does not pay back within five years." },
];

export function SurvivalCurve() {
  const [horizon, setHorizon] = useState<"3" | "5">("5");
  const [selected, setSelected] = useState(0);
  const [drawn, setDrawn] = useState(false);
  const [auto, setAuto] = useState(false);
  const h = Number(horizon);
  const STEP_MS = 4500;

  // Tour mode: step through the portfolio until the visitor takes over (WCAG 2.2.2: it can be paused).
  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setAuto(true);
  }, []);
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => setSelected((x) => (x + 1) % SAMPLE.length), STEP_MS);
    return () => clearTimeout(t);
  }, [auto, selected]);

  // One orchestrated moment: the lines draw in on load and again when the horizon changes.
  useEffect(() => {
    setDrawn(false);
    const t = requestAnimationFrame(() => requestAnimationFrame(() => setDrawn(true)));
    return () => cancelAnimationFrame(t);
  }, [horizon]);

  const s = SAMPLE[selected];
  const survivors = SAMPLE.filter((x) => x.payback != null && x.payback <= h).length;

  return (
    <figure className="flex flex-col gap-4 rounded-[20px] border border-rule bg-panel p-5 sm:p-7">
      <figcaption className="flex flex-wrap items-start justify-between gap-3">
        <span className="flex flex-col gap-1">
          <span className="font-display text-[20px] font-semibold tracking-[-0.02em]">Survival curve</span>
          <span className="text-[13px] text-ink-3" aria-live="polite">
            {survivors} of {SAMPLE.length} sample bets pay back within {h} years. Select one to see why.
          </span>
        </span>
        <span className="flex items-center gap-2">
          <button type="button" onClick={() => setAuto((a) => !a)} aria-label={auto ? "Pause the tour" : "Play the tour"}
            className="flex size-8 items-center justify-center rounded-[8px] border border-rule-strong text-ink-2 hover:bg-sunk hover:text-ink">
            {auto ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
          </button>
          <Segmented label="Horizon" value={horizon} onChange={(v) => setHorizon(v as "3" | "5")}
            options={[{ value: "3", label: "3 years" }, { value: "5", label: "5 years" }]} />
        </span>
      </figcaption>

      <ul className="flex flex-col gap-1">
        {SAMPLE.map((x, i) => (
          <li key={x.name}>
            <button type="button" onClick={() => { setSelected(i); setAuto(false); }} aria-pressed={selected === i}
              className={cx("relative grid w-full overflow-hidden grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 rounded-[10px] px-2.5 py-2 text-left sm:grid-cols-[minmax(0,12.5rem)_minmax(0,1fr)_7rem] sm:gap-x-5",
                selected === i ? "bg-accent-soft" : "hover:bg-sunk")}>
              {auto && selected === i && (
                <span key={`p-${i}`} aria-hidden className="anim-progress absolute inset-x-0 bottom-0 h-[2px] bg-accent" style={{ animationDuration: `${STEP_MS}ms` }} />
              )}
              <span className="truncate text-[13.5px] font-medium" title={x.name}>{x.name}</span>
              <span className="flex items-center gap-1.5 justify-self-end text-[12.5px] text-ink-2 sm:order-last sm:justify-self-start">
                <VerdictMark verdict={x.verdict} /> {x.verdict}
              </span>
              <span className="col-span-2 overflow-hidden sm:col-span-1">
                <span className="block transition-[width] duration-700 ease-out motion-reduce:transition-none"
                  style={{ width: drawn ? "100%" : "0%", transitionDelay: drawn ? `${i * 60}ms` : "0ms" }}>
                  <LifeLine paybackYears={x.payback} horizon={h} showCaption={false} />
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div key={s.name} className="anim-rise flex flex-col gap-3 rounded-[14px] bg-sunk p-4" aria-live={auto ? "off" : "polite"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-display text-[16px] font-semibold tracking-[-0.01em]">{s.name}</span>
          <span className="flex items-center gap-1.5 text-[13px] font-medium"><VerdictMark verdict={s.verdict} /> {s.verdict}</span>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] sm:grid-cols-4">
          <div><dt className="text-ink-3">Score</dt><dd className="num font-semibold">{s.score.toFixed(1)} / 100</dd></div>
          <div><dt className="text-ink-3">NPV (5 years)</dt><dd className={cx("num font-semibold", s.npv < 0 && "text-neg")}>{money(s.npv, { compact: true })}</dd></div>
          <div><dt className="text-ink-3">Payback</dt><dd className="font-semibold">{lifeLineCaption(s.payback, h).replace("Pays back in ", "")}</dd></div>
          <div><dt className="text-ink-3">Top risk</dt><dd><RiskBadge level={s.risk} /></dd></div>
        </dl>
        <p className="text-[13.5px] leading-relaxed text-ink-2">{s.why}</p>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 text-[12.5px] text-ink-2">
        <span className="flex items-center gap-2"><span className="h-2 w-6 rounded-full bg-rule-strong" aria-hidden /> Repaying</span>
        <span className="flex items-center gap-2"><span className="h-2 w-6 rounded-full" style={{ background: "var(--series-1)" }} aria-hidden /> Paid back</span>
        <span className="flex items-center gap-2"><span className="h-2 w-6 rounded-full" style={{ background: "var(--coral)" }} aria-hidden /> Never pays back</span>
      </div>
      <p className="text-[12px] text-ink-3">Northbridge Meridian Group is fictional. These are the engine&apos;s results for the demo&apos;s sample data; verdicts are for the 5-year evaluation.</p>
    </figure>
  );
}
