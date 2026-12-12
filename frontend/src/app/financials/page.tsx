"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ApiError, post, useApi } from "@/lib/api";
import type { FinancialResult, InitiativeList, ScenarioItem } from "@/lib/types";
import { money, pct, years } from "@/lib/format";
import { CashFlowChart } from "@/components/charts";
import { cx, EmptyState, ErrorState, Field, inputClass, Loading, Metric, PageHeader, Panel, Segmented, TermLabel } from "@/components/ui";

type Preview = FinancialResult & { scenario: { id: string; name: string } };

function Financials() {
  const router = useRouter();
  const params = useSearchParams();
  const list = useApi<InitiativeList>("/api/initiatives?page_size=100&sort=name&order=asc");
  const id = params.get("id") ?? list.data?.items[0]?.id ?? null;
  const scenarios = useApi<{ items: ScenarioItem[] }>(id ? `/api/initiatives/${id}/scenarios` : null);
  const [scenarioId, setScenarioId] = useState<string>("");
  const [horizon, setHorizon] = useState<number | null>(null);
  const [rate, setRate] = useState<string>("");
  const [data, setData] = useState<Preview | null>(null);
  const [error, setError] = useState<string[] | null>(null);

  useEffect(() => { setScenarioId(""); setHorizon(null); setRate(""); setData(null); }, [id]);

  useEffect(() => {
    if (!id) return;
    const r = rate === "" ? null : Number(rate) / 100;
    if (r !== null && (Number.isNaN(r) || r < 0 || r >= 1)) { setError(["Enter a discount rate of at least 0% and below 100%."]); return; }
    setError(null);
    const t = setTimeout(() => {
      post<Preview>(`/api/initiatives/${id}/financials/preview`, { scenario_id: scenarioId || null, horizon_years: horizon, discount_rate: r })
        .then((d) => { setData(d); if (horizon === null) setHorizon(d.inputs.horizon_years); if (rate === "") setRate(String(+(d.inputs.discount_rate * 100).toFixed(2))); })
        .catch((e) => { setData(null); setError(e instanceof ApiError ? e.messages : [String(e)]); });
    }, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, scenarioId, horizon, rate]);

  const header = <PageHeader title="Financial intelligence"
    description="Returns, cash flows and break-even for one initiative. Change the horizon or discount rate to test the case; nothing here changes the saved assumptions." />;

  if (list.error) return <>{header}<ErrorState messages={list.error.messages} onRetry={list.reload} /></>;
  if (!list.data) return <>{header}<Loading /></>;
  if (list.data.items.length === 0) return <>{header}<EmptyState title="No initiatives yet">Add an initiative with financial assumptions to analyse it here.</EmptyState></>;

  const f = data;
  const saved = scenarios.data?.items.find((s) => s.id === (scenarioId || scenarios.data?.items[0]?.id))?.assumptions;

  return (
    <>
      {header}
      <div className="mb-5 flex flex-wrap items-end gap-4 rounded-md border border-rule bg-panel p-4">
        <div className="min-w-[240px] flex-1"><Field label="Initiative" htmlFor="ini">
          <select id="ini" className={inputClass} value={id ?? ""} onChange={(e) => router.replace(`/financials?id=${e.target.value}`)}>
            {list.data.items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select></Field></div>
        <div className="min-w-[180px]"><Field label="Scenario" htmlFor="sc">
          <select id="sc" className={inputClass} value={scenarioId} onChange={(e) => setScenarioId(e.target.value)}>
            {scenarios.data?.items.map((s) => <option key={s.id} value={s.scenario_type === "base" ? "" : s.id}>{s.name}</option>)}
          </select></Field></div>
        <div><div className="mb-1 text-[13px] font-medium"><TermLabel k="horizon">Investment horizon</TermLabel></div>
          <Segmented label="Investment horizon" value={horizon ?? 5} onChange={setHorizon}
            options={[{ value: 3, label: "3 years" }, { value: 5, label: "5 years" }, ...(horizon && ![3, 5].includes(horizon) ? [{ value: horizon, label: `${horizon} years` }] : [])]} /></div>
        <div className="w-[130px]"><Field label="Discount rate" htmlFor="rate" term="discountRate">
          <div className="relative"><input id="rate" type="number" step="0.5" className={cx(inputClass, "pr-7")} value={rate} onChange={(e) => setRate(e.target.value)} />
            <span className="absolute top-2 right-2.5 text-ink-3">%</span></div></Field></div>
        {id && <Link href={`/initiatives/${id}`} className="ml-auto self-center text-[13px] underline">Open evaluation</Link>}
      </div>

      {error && <ErrorState messages={error} />}
      {!f && !error && <Loading label="Calculating" />}

      {f && (
        <>
          {!f.complete && <p className="mb-4 rounded-md border border-rule-strong bg-panel p-3 text-[13px]"><strong>Incomplete evaluation.</strong> {f.notes[0]}</p>}
          {saved && (horizon !== saved.horizon_years || Math.abs(Number(rate) / 100 - saved.discount_rate) > 1e-9) && (
            <p className="mb-4 text-[12.5px] text-ink-2">Exploring: saved assumptions use {saved.horizon_years} years at {pct(saved.discount_rate, 1)}. The recommendation is based on the saved values.</p>
          )}

          <section className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-rule bg-rule sm:grid-cols-4">
            {[
              <Metric key="roi" label="ROI" term="roi" value={pct(f.roi)} tone={f.roi === null ? "muted" : f.roi < 0 ? "neg" : undefined} sub={f.roi === null ? "Undefined: zero investment" : `Over ${f.inputs.horizon_years} years`} />,
              <Metric key="npv" label="NPV" term="npv" value={money(f.npv)} tone={f.npv < 0 ? "neg" : undefined} sub={`At ${pct(f.inputs.discount_rate, 1)}`} />,
              <Metric key="irr" label="IRR" term="irr" value={pct(f.irr, 1)} tone={f.irr === null ? "muted" : undefined} sub={f.irr === null ? "Not defined for these cash flows" : `Versus ${pct(f.inputs.discount_rate, 1)} hurdle`} />,
              <Metric key="pb" label="Payback period" term="payback" value={years(f.payback_years)} tone={f.payback_years === null ? "muted" : undefined}
                sub={f.payback_years === null ? `Not within ${f.inputs.horizon_years} years` : `Discounted: ${years(f.discounted_payback_years)}`} />,
              <Metric key="ic" label="Implementation cost" value={money(f.inputs.implementation_cost)} sub="Year 0" />,
              <Metric key="ox" label="Operating expenses" term="opex" value={money(f.annual_operating_cost)} sub="Per full live year" />,
              <Metric key="ab" label="Annual benefits" value={money(f.annual_gross_benefit)} sub={`At ${pct(f.inputs.adoption_rate)} adoption`} />,
              <Metric key="nb" label="Annual net benefit" value={money(f.annual_net_benefit)} tone={f.annual_net_benefit < 0 ? "neg" : undefined} sub="Benefits − operating costs" />,
            ].map((m, i) => <div key={i} className="bg-panel px-4 py-3.5">{m}</div>)}
          </section>

          <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
            <Panel title="Cash flow projection" aside="Year 0 is the investment; cash flows discounted at year end">
              <CashFlowChart cashFlows={f.cash_flows} projection={f.projection} horizon={f.inputs.horizon_years} />
            </Panel>
            <Panel title="Break-even analysis">
              <dl className="flex flex-col gap-4 text-[13px]">
                <div>
                  <dt className="text-ink-2"><TermLabel k="breakEvenBenefit">Break-even annual net benefit</TermLabel></dt>
                  <dd className="text-[20px] font-semibold">{money(f.break_even_annual_net_benefit)}</dd>
                  {f.break_even_annual_net_benefit !== null && <dd className="text-ink-3">Expected: {money(f.annual_net_benefit)} a year, {f.annual_net_benefit >= f.break_even_annual_net_benefit ? "above" : "below"} break-even
                    {f.break_even_annual_net_benefit > 0 && ` by ${pct(Math.abs(f.annual_net_benefit / f.break_even_annual_net_benefit - 1))}`}.</dd>}
                </div>
                <div>
                  <dt className="text-ink-2"><TermLabel k="breakEvenAdoption">Break-even adoption rate</TermLabel></dt>
                  <dd className="text-[20px] font-semibold">{f.break_even_adoption_rate === null ? "n/a" : f.break_even_adoption_rate > 1 ? "Not reachable" : pct(f.break_even_adoption_rate)}</dd>
                  <dd className="text-ink-3">{f.break_even_adoption_rate === null ? "Undefined when the expected gross benefit is zero or negative." :
                    f.break_even_adoption_rate > 1 ? `Would need ${pct(f.break_even_adoption_rate)} adoption, which is impossible.` : `Planned adoption: ${pct(f.inputs.adoption_rate)}.`}</dd>
                </div>
              </dl>
              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-rule pt-3 text-[13px]">
                  <div><dt className="text-ink-2">Cumulative after 3 years</dt><dd className={cx("text-[16px] font-semibold", f.checkpoints.year_3_cumulative_net < 0 && "text-neg")}>{money(f.checkpoints.year_3_cumulative_net)}</dd></div>
                  <div><dt className="text-ink-2">Cumulative after 5 years</dt><dd className={cx("text-[16px] font-semibold", f.checkpoints.year_5_cumulative_net < 0 && "text-neg")}>{money(f.checkpoints.year_5_cumulative_net)}</dd></div>
              </dl>
            </Panel>
          </div>

          <Panel className="mt-5" title="Year-by-year projection" bodyClass="p-0 overflow-x-auto">
            <table className="w-full min-w-[820px] text-right text-[13px]">
              <thead><tr className="border-b border-rule text-[12px] text-ink-3">
                {["Year", "Live", "Benefits", "Operating costs", "Net cash flow", "Cumulative", "Discount factor", "Present value", "Cumulative PV"].map((h, n) =>
                  <th key={h} className={cx("py-2 font-normal", n === 0 ? "pl-4 text-left" : "pr-4")}>{h}</th>)}
              </tr></thead>
              <tbody>
                <tr className="border-b border-rule"><td className="py-2 pl-4 text-left">0</td><td className="pr-4">–</td><td className="pr-4">–</td><td className="pr-4">–</td>
                  <td className="pr-4 text-neg">{money(-f.inputs.implementation_cost)}</td><td className="pr-4 text-neg">{money(-f.inputs.implementation_cost)}</td><td className="pr-4">1.0000</td>
                  <td className="pr-4 text-neg">{money(-f.inputs.implementation_cost)}</td><td className="pr-4 text-neg">{money(-f.inputs.implementation_cost)}</td></tr>
                {f.projection.map((y) => (
                  <tr key={y.year} className={cx("border-b border-rule last:border-0", y.year > f.inputs.horizon_years && "text-ink-3")}>
                    <td className="py-2 pl-4 text-left">{y.year}{y.year > f.inputs.horizon_years && " (beyond horizon)"}</td>
                    <td className="pr-4">{pct(y.live_fraction)}</td><td className="pr-4">{money(y.benefits)}</td><td className="pr-4">{money(y.operating_costs)}</td>
                    <td className={cx("pr-4", y.net_cash_flow < 0 && "text-neg")}>{money(y.net_cash_flow)}</td>
                    <td className={cx("pr-4", y.cumulative_cash_flow < 0 && "text-neg")}>{money(y.cumulative_cash_flow)}</td>
                    <td className="pr-4">{y.discount_factor.toFixed(4)}</td><td className="pr-4">{money(y.present_value)}</td>
                    <td className={cx("pr-4", y.cumulative_present_value < 0 && "text-neg")}>{money(y.cumulative_present_value)}</td>
                  </tr>))}
              </tbody>
            </table>
          </Panel>

          <Panel className="mt-5" title="How these numbers are calculated">
            <div className="grid gap-x-8 gap-y-4 text-[13px] md:grid-cols-2">
              <Formula name="Annual gross benefit" f="adoption × (savings × productivity + revenue × margin)"
                v={`${pct(f.inputs.adoption_rate)} × (${money(f.inputs.annual_savings)} × ${f.inputs.productivity_multiplier}${f.inputs.annual_revenue_impact === 0 ? "" : ` + ${money(f.inputs.annual_revenue_impact)} × ${f.inputs.revenue_margin === null ? "(margin not provided, so revenue excluded)" : pct(f.inputs.revenue_margin)}`}) = ${money(f.annual_gross_benefit)}`} />
              <Formula name="Net cash flow in year t" f="(gross benefit − 12 × monthly opex) × share of year live"
                v={`(${money(f.annual_gross_benefit)} − ${money(f.annual_operating_cost)}) × live share; go-live after ${f.inputs.implementation_delay_months} months`} />
              <Formula name="NPV" f="−investment + Σ net cash flowₜ ÷ (1 + r)ᵗ" v={`${money(f.npv)} at r = ${pct(f.inputs.discount_rate, 1)}`} />
              <Formula name="ROI" f="(Σ net cash flows − investment) ÷ investment"
                v={f.roi === null ? "Undefined: investment is zero (division by zero)." : `(${money(f.total_net_benefit)} − ${money(f.inputs.implementation_cost)}) ÷ ${money(f.inputs.implementation_cost)} = ${pct(f.roi, 1)}`} />
              <Formula name="IRR" f="the r at which NPV = 0 (unique only when cash flows change sign once)" v={f.irr === null ? "Not reported for these cash flows." : pct(f.irr, 2)} />
              <Formula name="Payback" f="(t − 1) + remaining balance ÷ cash flow in year t" v={f.payback_years === null ? "Not reached within the horizon." : years(f.payback_years)} />
            </div>
            <p className="mt-4 text-[12px] text-ink-3">Not modelled: taxes, depreciation, inflation, terminal value. <Link href="/methodology" className="underline">Full methodology</Link></p>
          </Panel>
        </>
      )}
    </>
  );
}

function Formula({ name, f, v }: { name: string; f: string; v: string }) {
  return (
    <div>
      <div className="font-semibold">{name}</div>
      <div className="mt-0.5 font-display text-[15px] font-medium text-ink-2">{f}</div>
      <div className="mt-0.5 text-ink-2">{v}</div>
    </div>
  );
}

export default function FinancialsPage() {
  return <Suspense><Financials /></Suspense>;
}
