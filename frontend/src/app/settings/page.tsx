"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, post, put, useApi } from "@/lib/api";
import type { Settings } from "@/lib/types";
import { Button, cx, ErrorState, Field, FormErrors, inputClass, Loading, PageHeader, Panel, VerdictMark } from "@/components/ui";

export default function SettingsPage() {
  const { data, error, reload, setData } = useApi<Settings>("/api/settings");
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [th, setTh] = useState({ pursue: "", pilot: "", reassess: "" });
  const [rules, setRules] = useState({ require_positive_npv_for_pursue: true, critical_risk_override: true });
  const [msg, setMsg] = useState<string | null>(null);
  const [errs, setErrs] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!data) return;
    setWeights(Object.fromEntries(data.criteria.map((c) => [c.key, String(c.weight)])));
    setTh({ pursue: String(data.thresholds.pursue), pilot: String(data.thresholds.pilot), reassess: String(data.thresholds.reassess) });
    setRules(data.rules);
  }, [data]);

  if (error) return <ErrorState messages={error.messages} onRetry={reload} />;
  if (!data) return <Loading label="Loading settings" />;

  const total = Object.values(weights).reduce((a, v) => a + (Number(v) || 0), 0);
  const totalOk = Math.abs(total - 100) < 1e-6 && Object.values(weights).every((v) => v !== "" && Number(v) >= 0);
  const t = { pursue: Number(th.pursue), pilot: Number(th.pilot), reassess: Number(th.reassess) };
  const thOk = [t.pursue, t.pilot, t.reassess].every((v) => th.pursue !== "" && !Number.isNaN(v)) && 0 <= t.reassess && t.reassess < t.pilot && t.pilot < t.pursue && t.pursue <= 100;
  const weightsDirty = data.criteria.some((c) => Number(weights[c.key]) !== c.weight);

  async function run(label: string, fn: () => Promise<Settings>) {
    setBusy(label); setErrs(null); setMsg(null);
    try { setData(await fn()); setMsg(`${label} saved. Existing evaluations are now marked stale; re-evaluate initiatives to apply the change. Past results stay in history.`); }
    catch (e) { setErrs(e instanceof ApiError ? e.messages : [String(e)]); }
    finally { setBusy(null); setConfirmReset(false); }
  }

  return (
    <>
      <PageHeader title="Evaluation framework" description="How initiatives are scored and when each recommendation applies. Changes apply to future evaluations in this workspace only."
        actions={confirmReset ? (
          <span className="flex items-center gap-2 text-[13px]">Restore default weights and thresholds?
            <Button variant="danger" busy={busy === "Defaults"} onClick={() => run("Defaults", () => post<Settings>("/api/settings/reset"))}>Reset to defaults</Button>
            <Button variant="ghost" onClick={() => setConfirmReset(false)}>Cancel</Button></span>
        ) : <Button onClick={() => setConfirmReset(true)}>Reset to defaults</Button>} />

      <div aria-live="polite">{msg && <p className="mb-4 rounded-md border border-rule bg-panel px-4 py-2.5 text-[13px]">{msg}</p>}</div>
      <div className="mb-4 empty:hidden"><FormErrors messages={errs} /></div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Criteria and weights" aside={<span className={cx("font-semibold", totalOk ? "text-ink" : "text-neg")}>Total {Number(total.toFixed(2))}%{totalOk ? "" : " (must equal 100%)"}</span>}>
          <table className="w-full text-[13px]">
            <thead><tr className="text-left text-[12px] text-ink-3"><th className="pb-2 font-normal">Criterion</th><th className="pb-2 font-normal">Default</th><th className="w-[120px] pb-2 font-normal">Weight</th></tr></thead>
            <tbody>
              {data.criteria.map((c) => (
                <tr key={c.key} className="border-t border-rule align-top">
                  <td className="py-2.5 pr-3">
                    <div className="font-medium">{c.name} {Number(weights[c.key]) === 0 && <span className="font-normal text-ink-3">(switched off)</span>}</div>
                    <div className="text-[12px] text-ink-3">{c.rating_guide}{c.direction === "lower_is_better" && ". Flipped before weighting."}</div>
                  </td>
                  <td className="py-2.5 pr-3 text-ink-2">{c.default_weight}%</td>
                  <td className="py-2.5">
                    <div className="relative">
                      <input aria-label={`${c.name} weight`} type="number" min={0} max={100} step={1} className={cx(inputClass, "pr-7")}
                        value={weights[c.key] ?? ""} onChange={(e) => setWeights({ ...weights, [c.key]: e.target.value })} />
                      <span className="absolute top-2 right-2.5 text-ink-3">%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button variant="primary" disabled={!totalOk || !weightsDirty} busy={busy === "Weights"}
              onClick={() => run("Weights", () => put<Settings>("/api/settings/weights", { weights: Object.fromEntries(Object.entries(weights).map(([k, v]) => [k, Number(v)])) }))}>Save weights</Button>
            <span className="text-[12px] text-ink-3">Set a weight to 0 to leave a criterion out. The eight criteria themselves are fixed so scores stay comparable across initiatives and over time.</span>
          </div>
        </Panel>

        <div className="flex flex-col gap-5">
          <Panel title="Recommendation thresholds">
            <div className="flex flex-col gap-3">
              {([["pursue", "Pursue"], ["pilot", "Pilot first"], ["reassess", "Reassess"]] as const).map(([k, label]) => (
                <Field key={k} label={`${label}: score at least`} htmlFor={`th-${k}`}>
                  <div className="flex items-center gap-2"><VerdictMark verdict={label} />
                    <input id={`th-${k}`} type="number" min={0} max={100} className={inputClass} value={th[k]} onChange={(e) => setTh({ ...th, [k]: e.target.value })} /></div>
                </Field>
              ))}
              <p className="flex items-center gap-2 text-[13px] text-ink-2"><VerdictMark verdict="Do not pursue" /> Do not pursue: below {th.reassess || "the Reassess threshold"}</p>
              {!thOk && <p className="text-[12.5px] text-neg">Thresholds must satisfy 0 ≤ Reassess &lt; Pilot first &lt; Pursue ≤ 100.</p>}
            </div>
          </Panel>
          <Panel title="Guardrails" aside="Each can only lower a recommendation">
            <div className="flex flex-col gap-3 text-[13px]">
              <label className="flex gap-2.5"><input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={rules.require_positive_npv_for_pursue}
                onChange={(e) => setRules({ ...rules, require_positive_npv_for_pursue: e.target.checked })} />
                <span><span className="font-medium">Negative NPV cannot be Pursue.</span> <span className="text-ink-2">Caps it at Pilot first.</span></span></label>
              <label className="flex gap-2.5"><input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={rules.critical_risk_override}
                onChange={(e) => setRules({ ...rules, critical_risk_override: e.target.checked })} />
                <span><span className="font-medium">Unresolved critical risk overrides the numbers.</span> <span className="text-ink-2">Caps it at Reassess.</span></span></label>
              <p className="text-[12px] text-ink-3">Always on: an evaluation with a revenue impact but no contribution margin is capped at Reassess.</p>
              <Button variant="primary" className="self-start" disabled={!thOk} busy={busy === "Thresholds"}
                onClick={() => run("Thresholds", () => put<Settings>("/api/settings/thresholds", { ...t, ...rules }))}>Save thresholds and guardrails</Button>
            </div>
          </Panel>
          <p className="text-[12.5px] text-ink-2">The reasoning behind these defaults is explained in the <Link href="/methodology" className="underline">methodology</Link>.</p>
        </div>
      </div>
    </>
  );
}
