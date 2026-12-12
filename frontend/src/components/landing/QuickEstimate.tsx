"use client";

import { TransitionLink } from "@/components/TransitionLink";
import { useEffect, useId, useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { LifeLine } from "@/components/LifeLine";
import { CountUp } from "./CountUp";
import { cx, Segmented } from "@/components/ui";
import { money, pct } from "@/lib/format";

const PRESETS = [
  { label: "Chatbot pilot", cost: 60000, monthly: 2500, savings: 45000 },
  { label: "Document automation", cost: 150000, monthly: 3000, savings: 90000 },
  { label: "Moonshot platform", cost: 450000, monthly: 15000, savings: 160000 },
];

type Result = { npv: number; roi: number | null; payback_years: number | null; cash_flows: number[] };

function Slider({ label, value, min, max, step, onChange, hint }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; hint: string;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[14px] font-medium">{label}</label>
        <output htmlFor={id} className="num font-display text-[17px] font-semibold">{money(value)}</output>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))} aria-describedby={`${id}-hint`}
        className="h-2 w-full cursor-pointer accent-[var(--accent)]" />
      <span id={`${id}-hint`} className="text-[12px] text-ink-3">{hint}</span>
    </div>
  );
}

/** Live estimate from the real engine (POST /api/financials). Financial view only: a verdict also needs scores and risks. */
export function QuickEstimate() {
  const [cost, setCost] = useState(150000);
  const [monthly, setMonthly] = useState(3000);
  const [savings, setSavings] = useState(90000);
  const [horizon, setHorizon] = useState<3 | 5>(5);
  const [result, setResult] = useState<Result | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setState("loading");
      try {
        const r = await fetch("/api/financials", {
          method: "POST", signal: ctrl.signal, headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ implementation_cost: cost, monthly_operating_cost: monthly, annual_savings: savings, horizon_years: horizon }),
        });
        if (!r.ok) throw new Error(String(r.status));
        setResult(await r.json());
        setState("ok");
      } catch (e) {
        if (!ctrl.signal.aborted) setState("error");
      }
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [cost, monthly, savings, horizon, attempt]);

  const flows = result?.cash_flows ?? [];
  const maxAbs = Math.max(1, ...flows.map((v) => Math.abs(v)));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 rounded-[20px] border border-rule bg-panel p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <form className="flex flex-col gap-6" onSubmit={(e) => e.preventDefault()} aria-label="Your AI initiative">
        <div className="flex flex-col gap-2">
          <span className="text-[13px] text-ink-3" id="presets-label">Start from an example</span>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="presets-label">
            {PRESETS.map((p) => {
              const on = p.cost === cost && p.monthly === monthly && p.savings === savings;
              return (
                <button key={p.label} type="button" aria-pressed={on} onClick={() => { setCost(p.cost); setMonthly(p.monthly); setSavings(p.savings); }}
                  className={cx("rounded-full border px-3.5 py-1.5 text-[13px] font-medium", on ? "border-accent bg-accent-soft text-accent" : "border-rule-strong text-ink-2 hover:bg-sunk hover:text-ink")}>
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>
        <Slider label="Implementation cost" value={cost} min={10000} max={500000} step={5000} onChange={setCost} hint="One-time cost to build and launch." />
        <Slider label="Monthly running cost" value={monthly} min={0} max={20000} step={250} onChange={setMonthly} hint="Licences, hosting and support after go-live." />
        <Slider label="Annual savings" value={savings} min={0} max={400000} step={5000} onChange={setSavings} hint="What it saves each year at full adoption." />
        <div className="flex items-center justify-between gap-3">
          <span className="text-[14px] font-medium">Horizon</span>
          <Segmented label="Estimate horizon" value={horizon} onChange={(v) => setHorizon(v)}
            options={[{ value: 3, label: "3 years" }, { value: 5, label: "5 years" }]} />
        </div>
      </form>

      <section aria-label="Estimate" className="flex flex-col gap-5 rounded-[14px] bg-sunk p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="font-display text-[17px] font-semibold tracking-[-0.01em]">Would it survive?</span>
          {state === "loading" && <Loader2 className="size-4 animate-spin text-ink-3" aria-hidden />}
        </div>

        {state === "error" && !result ? (
          <div role="alert" className="flex flex-col items-start gap-2 text-[14px] text-ink-2">
            <p>The calculator is waking up. The free server sleeps when idle and takes about a minute to start.</p>
            <button type="button" onClick={() => setAttempt((a) => a + 1)} className="rounded-[8px] border border-rule-strong px-3 py-1.5 font-medium hover:bg-panel">Try again</button>
          </div>
        ) : (
          <div aria-live="polite" aria-busy={state === "loading"} className={cx("flex flex-col gap-5", !result && "opacity-60")}>
            <dl className="grid grid-cols-3 gap-4">
              <div><dt className="text-[12.5px] text-ink-3">NPV at 10%</dt>
                <dd data-testid="estimate-npv" className={cx("num font-display text-[24px] font-semibold tracking-[-0.02em]", (result?.npv ?? 0) < 0 && "text-neg")}>{result ? <CountUp value={result.npv} format={(v) => money(v, { compact: true })} /> : "…"}</dd></div>
              <div><dt className="text-[12.5px] text-ink-3">ROI</dt>
                <dd className={cx("num font-display text-[24px] font-semibold tracking-[-0.02em]", (result?.roi ?? 0) < 0 && "text-neg")}>{result ? (result.roi == null ? pct(null) : <CountUp value={result.roi} format={(v) => pct(v)} />) : "…"}</dd></div>
              <div><dt className="text-[12.5px] text-ink-3">Payback</dt>
                <dd className="font-display text-[24px] font-semibold tracking-[-0.02em]">{result ? (result.payback_years == null ? "Never" : `${result.payback_years.toFixed(1)} yrs`) : "…"}</dd></div>
            </dl>
            <LifeLine paybackYears={result?.payback_years ?? null} horizon={horizon} />
            {flows.length > 0 && (
              <figure className="flex flex-col gap-2">
                <figcaption className="text-[12.5px] text-ink-3">Net cash flow by year (year 0 is the investment)</figcaption>
                <div className="flex h-24 items-center gap-1.5" aria-hidden>
                  {flows.map((v, i) => (
                    <div key={i} className="flex h-full flex-1 flex-col">
                      <div className="flex flex-1 items-end">{v > 0 && <div className="w-full rounded-t-[4px]" style={{ height: `${(v / maxAbs) * 100}%`, background: "var(--series-1)" }} />}</div>
                      <div className="h-px bg-rule-strong" />
                      <div className="flex flex-1 items-start">{v < 0 && <div className="w-full rounded-b-[4px]" style={{ height: `${(-v / maxAbs) * 100}%`, background: "var(--coral)" }} />}</div>
                    </div>
                  ))}
                </div>
                <div className="flex gap-1.5 text-center text-[11.5px] text-ink-3" aria-hidden>
                  {flows.map((_, i) => <span key={i} className="flex-1">Y{i}</span>)}
                </div>
                <span className="sr-only">{flows.map((v, i) => `Year ${i}: ${money(v)}`).join(". ")}</span>
              </figure>
            )}
          </div>
        )}

        <p className="text-[12.5px] leading-relaxed text-ink-3">
          Calculated live by AIgraveyard&apos;s engine: full adoption from day one, no delay, 10% discount rate. This is the
          financial view only; a verdict also weighs a scorecard and risks.
        </p>
        <TransitionLink href="/initiatives/new" className="inline-flex h-11 items-center gap-2 self-start rounded-[12px] bg-accent px-4 text-[14px] font-medium text-accent-ink hover:opacity-90">
          Get a full verdict in the demo <ArrowRight className="size-4" aria-hidden />
        </TransitionLink>
      </section>
    </div>
  );
}
