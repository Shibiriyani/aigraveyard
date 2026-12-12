"use client";

import { TransitionLink } from "@/components/TransitionLink";
import { useEffect, useId, useMemo, useState } from "react";
import { ArrowRight, Loader2, RotateCcw } from "lucide-react";
import { cx, VERDICT_VAR, VerdictMark } from "@/components/ui";
import { money, pct } from "@/lib/format";
import type { Recommendation } from "@/lib/types";

type Risk = { category: string; probability: number; impact: number; status: string };
type Inputs = { scores: Record<string, number>; financials: Record<string, number>; risks: Risk[] };
type Sample = { name: string; recommendation: Recommendation; score: number; npv: number; inputs: Inputs };
type Evaluation = {
  score: { total: number };
  financials: { npv: number; payback_years: number | null; roi: number | null };
  recommendation: { status: Recommendation; reasons: string[]; overrides: string[] };
};

const label = (c: string) => c.charAt(0).toUpperCase() + c.slice(1).replace(/_/g, " ");
const severity = (r: Risk) => r.probability * r.impact;

function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-rule px-3 py-2.5 hover:bg-sunk">
      <span className="flex flex-col text-[13.5px]">{children}</span>
      <span className="relative inline-flex shrink-0 items-center">
        <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span className="h-6 w-11 rounded-full bg-rule-strong transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--focus)]" />
        <span className="absolute left-1 size-4 rounded-full bg-panel transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

function Range({ label: text, value, display, min, max, step, onChange }: {
  label: string; value: number; display: string; min: number; max: number; step: number; onChange: (v: number) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13.5px] font-medium">{text}</label>
        <output htmlFor={id} className="num text-[14px] font-semibold">{display}</output>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))}
        className="h-2 w-full cursor-pointer accent-[var(--accent)]" />
    </div>
  );
}

/** "What would change the verdict?" Re-runs a fictional sample through POST /api/evaluate with the visitor's changes. */
export function VerdictLab() {
  const [samples, setSamples] = useState<Sample[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pick, setPick] = useState("Fraud detection system");
  const [resolved, setResolved] = useState<boolean[]>([]);
  const [costPct, setCostPct] = useState(100);
  const [adoption, setAdoption] = useState(100);
  const [result, setResult] = useState<Evaluation | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLoadError(false);
    fetch("/api/samples").then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d) => {
        const usable = (d?.initiatives ?? []).filter((s: Sample) => s?.inputs?.financials && s.inputs.scores && Array.isArray(s.inputs.risks));
        if (usable.length) setSamples(usable); else setLoadError(true); // an older API without inputs: show the notice, never crash
      }).catch(() => setLoadError(true));
  }, [attempt]);

  const sample = samples?.find((s) => s.name === pick) ?? samples?.[0] ?? null;
  const baseAdoption = Math.round(((sample?.inputs.financials.adoption_rate as number | undefined) ?? 1) * 100);

  const reset = () => {
    if (!sample) return;
    setResolved(sample.inputs.risks.map((r) => r.status === "resolved"));
    setCostPct(100);
    setAdoption(baseAdoption);
  };
  // Reset the controls whenever a different initiative is chosen (or the samples arrive).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(reset, [sample?.name]);

  const request = useMemo(() => {
    if (!sample || resolved.length !== sample.inputs.risks.length) return null;
    const f = sample.inputs.financials;
    return {
      scores: sample.inputs.scores,
      risks: sample.inputs.risks.map((r, i) => ({ ...r, status: resolved[i] ? "resolved" : r.status === "resolved" ? "open" : r.status })),
      financials: { ...f, implementation_cost: Math.round((f.implementation_cost * costPct) / 100), adoption_rate: adoption / 100 },
    };
  }, [sample, resolved, costPct, adoption]);

  useEffect(() => {
    if (!request) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await fetch("/api/evaluate", { method: "POST", signal: ctrl.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify(request) });
        if (r.ok) setResult(await r.json());
      } catch { /* aborted or offline: keep the last result */ }
      if (!ctrl.signal.aborted) setBusy(false);
    }, 200);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [request]);

  if (loadError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 rounded-[20px] border border-rule bg-panel p-8 text-[14px] text-ink-2">
        <p>The verdict lab can&apos;t reach the engine right now. The free server sleeps when idle and takes about a minute to start.</p>
        <button type="button" onClick={() => setAttempt((a) => a + 1)} className="rounded-[8px] border border-rule-strong px-3 py-1.5 font-medium hover:bg-sunk">Try again</button>
      </div>
    );
  }
  if (!samples || !sample) {
    return <div className="flex h-[420px] items-center justify-center rounded-[20px] border border-rule bg-panel text-[14px] text-ink-3" role="status"><Loader2 className="mr-2 size-4 animate-spin" aria-hidden /> Loading the sample portfolio…</div>;
  }

  const now = result?.recommendation.status ?? sample.recommendation;
  const changed = now !== sample.recommendation;
  const npvDelta = result ? result.financials.npv - sample.npv : 0;
  const notes = result ? [...result.recommendation.overrides, ...result.recommendation.reasons] : [];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 rounded-[20px] border border-rule bg-panel p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <form className="flex min-w-0 flex-col gap-5" onSubmit={(e) => e.preventDefault()} aria-label="Change the inputs">
        <div className="flex flex-col gap-2">
          <label htmlFor="lab-pick" className="text-[13.5px] font-medium">Initiative</label>
          <select id="lab-pick" value={pick} onChange={(e) => setPick(e.target.value)}
            className="h-11 w-full min-w-0 rounded-[10px] border border-rule-strong bg-panel px-3 text-[14px]">
            {samples.map((s) => <option key={s.name} value={s.name}>{s.name} ({s.recommendation})</option>)}
          </select>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[13.5px] font-medium">Mark risks as resolved</legend>
          {sample.inputs.risks.map((r, i) => (
            <Toggle key={`${sample.name}-${r.category}`} checked={!!resolved[i]} onChange={(v) => setResolved((xs) => xs.map((x, j) => (j === i ? v : x)))}>
              <span className="font-medium">{label(r.category)}</span>
              <span className={cx("text-[12px]", severity(r) >= 15 ? "text-neg" : "text-ink-3")}>
                Severity {severity(r)} of 25{severity(r) >= 15 ? ", critical" : ""}
              </span>
            </Toggle>
          ))}
        </fieldset>
        <Range label="Implementation cost" value={costPct} min={50} max={150} step={5} onChange={setCostPct}
          display={`${money(Math.round((sample.inputs.financials.implementation_cost * costPct) / 100), { compact: true })} (${costPct}%)`} />
        <Range label="Adoption at full rollout" value={adoption} min={10} max={100} step={5} onChange={setAdoption} display={`${adoption}%`} />
        <button type="button" onClick={reset} className="flex items-center gap-1.5 self-start text-[13px] text-ink-2 hover:text-ink">
          <RotateCcw className="size-3.5" aria-hidden /> Reset to the sample&apos;s inputs
        </button>
      </form>

      <section aria-label="Verdict" className="flex flex-col gap-5 rounded-[16px] bg-sunk p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] text-ink-3">Engine verdict</span>
          {busy && <Loader2 className="size-4 animate-spin text-ink-3" aria-hidden />}
        </div>
        <div aria-live="polite" className="flex flex-col gap-2">
          <p key={now} data-testid="lab-verdict" className="anim-rise flex items-center gap-3 font-display text-[40px] leading-none font-semibold tracking-[-0.03em]" style={{ color: VERDICT_VAR[now] }}>
            <VerdictMark verdict={now} size={20} /> {now}
          </p>
          <p className="text-[13.5px] text-ink-2">
            {changed ? <>Was <strong className="font-semibold">{sample.recommendation}</strong> with the sample&apos;s own inputs.</> : "Same as with the sample's own inputs."}
          </p>
        </div>
        <dl className="grid grid-cols-3 gap-4 border-y border-rule py-4">
          <div><dt className="text-[12.5px] text-ink-3">Score</dt><dd className="num font-display text-[22px] font-semibold">{result ? result.score.total.toFixed(1) : sample.score.toFixed(1)}</dd></div>
          <div><dt className="text-[12.5px] text-ink-3">NPV</dt>
            <dd className={cx("num font-display text-[22px] font-semibold", (result?.financials.npv ?? sample.npv) < 0 && "text-neg")}>{money(result?.financials.npv ?? sample.npv, { compact: true })}</dd>
            {Math.abs(npvDelta) >= 500 && <dd className={cx("num text-[12px]", npvDelta < 0 ? "text-neg" : "text-ink-3")}>{npvDelta > 0 ? "+" : ""}{money(npvDelta, { compact: true })} vs sample</dd>}</div>
          <div><dt className="text-[12.5px] text-ink-3">ROI</dt><dd className="num font-display text-[22px] font-semibold">{result ? pct(result.financials.roi) : "…"}</dd></div>
        </dl>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium">Why, in the engine&apos;s words</span>
          <ul className="flex flex-col gap-1.5 text-[13.5px] leading-relaxed text-ink-2">
            {notes.slice(0, 4).map((n) => <li key={n} className="flex gap-2"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-ink-3" aria-hidden />{n}</li>)}
          </ul>
        </div>
        <TransitionLink href="/overview" className="mt-auto inline-flex h-11 items-center gap-2 self-start rounded-[12px] bg-accent px-4 text-[14px] font-medium text-accent-ink hover:opacity-90">
          Explore the full evaluation <ArrowRight className="size-4" aria-hidden />
        </TransitionLink>
      </section>
    </div>
  );
}
