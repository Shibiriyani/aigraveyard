"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, post, useApi } from "@/lib/api";
import type { EvaluationRun, Initiative, ScenarioItem } from "@/lib/types";
import { dateTime, money, pct, years } from "@/lib/format";
import { ScoreBreakdown } from "@/components/ScoreBreakdown";
import { ExportButtons } from "@/components/ExportMenu";
import { AssumptionCheck } from "@/components/AssumptionCheck";
import { AssistantWorkbench } from "@/components/Assistant";
import { RiskMatrix } from "@/components/RiskMatrix";
import { Button, ButtonLink, cx, EmptyState, ErrorState, FormErrors, Loading, Metric, PageHeader, Panel, RiskBadge, SampleTag,
  TermLabel, VerdictBadge, VerdictMark } from "@/components/ui";

export default function InitiativePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const ini = useApi<Initiative>(`/api/initiatives/${id}`);
  const history = useApi<{ items: EvaluationRun[] }>(`/api/initiatives/${id}/evaluations`);
  const [runId, setRunId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string[] | null>(null);

  const baseRuns = history.data?.items ?? [];
  const latestBase = ini.data?.latest_evaluation?.run_id ?? null;
  const shownId = runId ?? latestBase ?? baseRuns[0]?.run_id ?? null;
  const run = useApi<EvaluationRun>(shownId ? `/api/evaluations/${shownId}` : null);

  async function evaluate() {
    setBusy(true); setErr(null);
    try {
      await post(`/api/initiatives/${id}/evaluate`);
      setRunId(null);
      await Promise.all([ini.reload(), history.reload()]);
    } catch (e) { setErr(e instanceof ApiError ? e.messages : [String(e)]); }
    finally { setBusy(false); }
  }

  async function duplicate() {
    try { const c = await post<Initiative>(`/api/initiatives/${id}/duplicate`); router.push(`/initiatives/${c.id}`); }
    catch (e) { setErr(e instanceof ApiError ? e.messages : [String(e)]); }
  }

  if (ini.error) return <ErrorState messages={ini.error.status === 404 ? ["This initiative does not exist in your workspace. It may have been deleted, or the demo was reset."] : ini.error.messages} />;
  if (!ini.data) return <Loading label="Loading initiative" />;
  const i = ini.data;
  const r = run.data?.result;
  const viewingOld = shownId !== latestBase && shownId !== null;

  return (
    <>
      <PageHeader
        title={i.name}
        description={<span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{i.department ?? "No department"}</span><span>Status: {i.status}</span>
          {i.owner_name && <span>Owner: {i.owner_name}</span>}{i.is_sample && <SampleTag />}{i.archived && <span className="text-neg">Archived</span>}
        </span>}
        actions={<>
          <ButtonLink href={`/initiatives/${id}/edit`}>Edit</ButtonLink>
          <Button onClick={duplicate}>Duplicate</Button>
          <ButtonLink href={`/financials?id=${id}`}>Financials</ButtonLink>
          <ExportButtons base={`/api/initiatives/${id}`} disabled={!i.latest_evaluation} label="Report" />
          <Button variant="primary" busy={busy} onClick={evaluate} disabled={!i.completeness.ready_to_evaluate}>
            {i.latest_evaluation ? "Re-evaluate" : "Evaluate"}
          </Button>
        </>}
      />
      <FormErrors messages={err} />

      {!i.latest_evaluation && (
        <EmptyState title="This initiative has not been evaluated" action={!i.completeness.ready_to_evaluate &&
          <ButtonLink href={`/initiatives/${id}/edit`} variant="primary">Complete the missing inputs</ButtonLink>}>
          {i.completeness.ready_to_evaluate ? "All required inputs are in place. Evaluate it to get a score, financial analysis and recommendation." : (
            <>Before it can be evaluated it needs: <ul className="mt-1 list-disc pl-5">{i.completeness.missing.map((m) => <li key={m}>{m}</li>)}</ul></>
          )}
        </EmptyState>
      )}

      {shownId && run.loading && !run.data && <Loading label="Loading evaluation" />}
      {run.error && <ErrorState messages={run.error.messages} onRetry={run.reload} />}

      {r && run.data && (
        <>
          {(i.latest_evaluation?.stale && !viewingOld) && (
            <p className="mb-4 rounded-md border border-rule-strong bg-panel px-4 py-2.5 text-[13px]">
              Inputs or framework settings changed after this evaluation ran on {dateTime(run.data.run_at)}. <button onClick={evaluate} className="font-semibold text-accent underline">Re-evaluate</button> to update it; this result stays in history.
            </p>
          )}
          {viewingOld && (
            <p className="mb-4 rounded-md border border-rule-strong bg-sunk px-4 py-2.5 text-[13px]">
              You are viewing a historical evaluation from {dateTime(run.data.run_at)} ({run.data.scenario_name}). <button className="font-semibold underline" onClick={() => setRunId(null)}>Back to the latest</button>
            </p>
          )}

          {/* Verdict: the one place the page raises its voice. */}
          <section aria-label="Recommendation" className="grid gap-6 rounded-md border border-rule bg-panel p-5 lg:grid-cols-[minmax(240px,320px)_1fr]">
            <div className="flex flex-col gap-3 lg:border-r lg:border-rule lg:pr-6">
              <div className="text-[12.5px] text-ink-2">Recommendation</div>
              <div className="flex items-center gap-3">
                <VerdictMark verdict={r.recommendation.status} size={22} />
                <span className="font-display text-[38px] leading-none font-medium tracking-[-0.015em]">{r.recommendation.status}</span>
              </div>
              {r.recommendation.base_status !== r.recommendation.status && (
                <p className="text-[12.5px] text-ink-2">The score alone would say <strong>{r.recommendation.base_status}</strong>. A guardrail lowered it.</p>
              )}
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-[34px] leading-none font-semibold tracking-[-0.02em]">{r.score.total.toFixed(1)}</span>
                <span className="text-ink-3">/ 100 <TermLabel k="score">opportunity score</TermLabel></span>
              </div>
              <div className="text-[12px] text-ink-3">Evaluated {dateTime(run.data.run_at)}, {run.data.scenario_name}, engine {run.data.engine_version}</div>
            </div>
            <div>
              <h2 className="mb-2 font-semibold">Why this recommendation</h2>
              <ol className="flex flex-col gap-2 text-[13.5px]">
                {r.recommendation.reasons.map((reason, n) => (
                  <li key={n} className="grid grid-cols-[22px_1fr] gap-1"><span className="text-ink-3">{n + 1}.</span><span>{reason}</span></li>
                ))}
              </ol>
              {r.recommendation.overrides.length > 0 && (
                <div className="mt-4 border-l-2 pl-3" style={{ borderColor: "var(--s-critical)" }}>
                  <h3 className="text-[13px] font-semibold">Guardrail overrides</h3>
                  <ul className="mt-1 text-[13px] text-ink-2">{r.recommendation.overrides.map((o) => <li key={o}>{o}</li>)}</ul>
                </div>
              )}
              <p className="mt-4 text-[12px] text-ink-3">Thresholds at evaluation: Pursue ≥ {r.settings.thresholds.pursue}, Pilot first ≥ {r.settings.thresholds.pilot}, Reassess ≥ {r.settings.thresholds.reassess}. <Link href="/methodology" className="underline">How recommendations work</Link></p>
            </div>
          </section>

          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            <Panel title="Financial performance" aside={<Link className="underline" href={`/financials?id=${id}`}>Open financial intelligence</Link>}>
              {!r.financials.complete && <p className="mb-3 text-[13px] font-medium">Incomplete: {r.financials.notes[0]}</p>}
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3">
                <Metric label="NPV" term="npv" value={money(r.financials.npv, { compact: true })} tone={r.financials.npv < 0 ? "neg" : undefined} sub={`${pct(r.financials.inputs.discount_rate, 1)} over ${r.financials.inputs.horizon_years} yrs`} />
                <Metric label="ROI" term="roi" value={pct(r.financials.roi)} tone={r.financials.roi === null ? "muted" : r.financials.roi < 0 ? "neg" : undefined} />
                <Metric label="IRR" term="irr" value={pct(r.financials.irr, 1)} tone={r.financials.irr === null ? "muted" : undefined} />
                <Metric label="Payback" term="payback" value={years(r.financials.payback_years)} tone={r.financials.payback_years === null ? "muted" : undefined} />
                <Metric label="Investment" value={money(r.financials.inputs.implementation_cost, { compact: true })} />
                <Metric label="Annual net benefit" value={money(r.financials.annual_net_benefit, { compact: true })} tone={r.financials.annual_net_benefit < 0 ? "neg" : undefined} sub="Once fully live" />
              </div>
              {r.financials.notes.length > 0 && <ul className="mt-4 list-disc pl-5 text-[12.5px] text-ink-2">{r.financials.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
            </Panel>

            <Panel title="Strengths and weaknesses" aside="Derived from the scorecard and financials">
              <div className="grid gap-5 sm:grid-cols-2">
                <div><h3 className="mb-1.5 text-[13px] font-semibold">Strengths</h3>
                  {r.strengths.length ? <ul className="flex flex-col gap-1.5 text-[13px] text-ink-2">{r.strengths.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="text-ink-3">None stand out.</p>}</div>
                <div><h3 className="mb-1.5 text-[13px] font-semibold">Weaknesses</h3>
                  {r.weaknesses.length ? <ul className="flex flex-col gap-1.5 text-[13px] text-ink-2">{r.weaknesses.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="text-ink-3">None stand out.</p>}</div>
              </div>
            </Panel>
          </div>

          <Panel className="mt-5" title="Weighted evaluation breakdown" aside="Bar length shows each criterion's weight; fill shows points earned">
            <div className="overflow-x-auto"><div className="min-w-[640px]"><ScoreBreakdown contributions={r.score.contributions} /></div></div>
          </Panel>

          <Panel className="mt-5" title="Risk assessment" aside={r.risks.average_severity !== null ? `Average severity ${r.risks.average_severity.toFixed(1)} of 25` : "No risks recorded"}>
            {r.risks.risks.length === 0 ? <p className="text-ink-2">No risks were recorded for this evaluation. <Link className="underline" href={`/initiatives/${id}/edit?step=5`}>Add risks</Link>.</p> : (
              <div className="grid gap-6 lg:grid-cols-[440px_1fr]">
                <RiskMatrix risks={r.risks.risks} />
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[480px] text-[13px]">
                    <thead><tr className="text-left text-[12px] text-ink-3"><th className="pb-2 font-normal">Risk</th><th className="pb-2 font-normal">P × I</th><th className="pb-2 font-normal">Level</th><th className="pb-2 font-normal">Status</th></tr></thead>
                    <tbody>{r.risks.risks.map((x) => (
                      <tr key={x.category} className="border-t border-rule align-top">
                        <td className="py-2 pr-3"><div className="font-medium">{x.name}</div><div className="text-[12px] text-ink-3">{x.notes || `Suggested: ${x.suggested_mitigation}`}</div></td>
                        <td className="py-2 pr-3 whitespace-nowrap">{x.probability} × {x.impact} = {x.severity}</td>
                        <td className="py-2 pr-3"><RiskBadge level={x.level} /></td>
                        <td className="py-2 capitalize">{x.status}</td>
                      </tr>))}</tbody>
                  </table>
                </div>
              </div>
            )}
          </Panel>

          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            <AssumptionCheck id={id} />
            <Panel title="Ask the strategy assistant" aside="Optional, AI-generated">
              <AssistantWorkbench initiativeId={id} compact />
            </Panel>
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-2">
            <Panel title="Key assumptions">
              <ul className="list-disc pl-5 text-[13px] text-ink-2">{r.key_assumptions.map((a) => <li key={a} className="mb-1">{a}</li>)}</ul>
            </Panel>
            <Scenarios id={id} onChange={() => history.reload()} />
          </div>
        </>
      )}

      {baseRuns.length > 0 && (
        <Panel className="mt-5" title="Evaluation history" aside="Saved snapshots are never changed by later edits" bodyClass="p-0 overflow-x-auto">
          <table className="w-full min-w-[720px] text-[13px]">
            <thead><tr className="border-b border-rule text-left text-[12px] text-ink-3">
              <th className="px-4 py-2 font-normal">Evaluated</th><th className="py-2 font-normal">Scenario</th><th className="py-2 text-right font-normal">Score</th>
              <th className="py-2 text-right font-normal">NPV</th><th className="py-2 text-right font-normal">ROI</th><th className="px-4 py-2 font-normal">Recommendation</th><th className="py-2 pr-4 font-normal"><span className="sr-only">Action</span></th>
            </tr></thead>
            <tbody>{baseRuns.map((h) => (
              <tr key={h.run_id} className={cx("border-b border-rule last:border-0", h.run_id === shownId && "bg-accent-soft/50")}>
                <td className="px-4 py-2 whitespace-nowrap">{dateTime(h.run_at)}</td>
                <td className="py-2">{h.scenario_name}</td>
                <td className="py-2 text-right font-semibold">{h.score.toFixed(1)}</td>
                <td className={cx("py-2 text-right", h.npv != null && h.npv < 0 && "text-neg")}>{money(h.npv, { compact: true })}</td>
                <td className="py-2 text-right">{pct(h.roi)}</td>
                <td className="px-4 py-2"><VerdictBadge verdict={h.recommendation} /></td>
                <td className="py-2 pr-4 text-right">{h.run_id === shownId ? <span className="text-ink-3">Showing</span> :
                  <button className="text-accent underline" onClick={() => { setRunId(h.run_id); window.scrollTo({ top: 0, behavior: "smooth" }); }}>View</button>}</td>
              </tr>))}</tbody>
          </table>
        </Panel>
      )}
    </>
  );
}

function Scenarios({ id, onChange }: { id: string; onChange: () => void }) {
  const { data, error, reload, setData } = useApi<{ items: ScenarioItem[] }>(`/api/initiatives/${id}/scenarios`);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string[] | null>(null);
  useEffect(() => { setErr(null); }, [id]);
  async function generate() {
    setBusy(true); setErr(null);
    try { setData(await post<{ items: ScenarioItem[] }>(`/api/initiatives/${id}/scenarios/presets`)); onChange(); }
    catch (e) { setErr(e instanceof ApiError ? e.messages : [String(e)]); } finally { setBusy(false); }
  }
  return (
    <Panel title="Scenario analysis" aside={<Button variant="ghost" busy={busy} onClick={generate}>
      {data?.items.some((s) => s.scenario_type !== "base") ? "Refresh presets" : "Add optimistic and pessimistic"}</Button>} bodyClass="p-0 overflow-x-auto">
      <FormErrors messages={err} />
      {error && <div className="p-4"><ErrorState messages={error.messages} onRetry={reload} /></div>}
      {data && (
        <table className="w-full min-w-[460px] text-[13px]">
          <thead><tr className="border-b border-rule text-left text-[12px] text-ink-3"><th className="px-4 py-2 font-normal">Scenario</th>
            <th className="py-2 text-right font-normal">NPV</th><th className="py-2 text-right font-normal">ROI</th><th className="py-2 text-right font-normal">Payback</th><th className="px-4 py-2 font-normal">Would be</th></tr></thead>
          <tbody>{data.items.map((s) => (
            <tr key={s.id} className="border-b border-rule last:border-0">
              <td className="px-4 py-2"><div className="font-medium">{s.name}</div><div className="text-[12px] text-ink-3">{s.description}</div></td>
              {s.result ? <>
                <td className={cx("py-2 text-right", s.result.npv < 0 && "text-neg")}>{money(s.result.npv, { compact: true })}</td>
                <td className="py-2 text-right">{pct(s.result.roi)}</td>
                <td className="py-2 text-right">{years(s.result.payback_years)}</td>
                <td className="px-4 py-2"><VerdictBadge verdict={s.result.recommendation} /></td>
              </> : <td colSpan={4} className="px-4 py-2 text-ink-3">{s.error?.join(" ")}</td>}
            </tr>))}</tbody>
        </table>
      )}
      <p className="px-4 py-2.5 text-[12px] text-ink-3">Calculated live with current scores and settings. Presets: optimistic costs −10%, benefits +20%, adoption +10 pts; pessimistic costs +25%, benefits −25%, operating cost +15%, adoption −15 pts, three months' extra delay.</p>
    </Panel>
  );
}
