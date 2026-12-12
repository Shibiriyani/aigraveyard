"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExportButtons } from "@/components/ExportMenu";
import { Plus } from "lucide-react";
import { useApi } from "@/lib/api";
import type { PortfolioSummary } from "@/lib/types";
import { money, num, pct } from "@/lib/format";
import { BenefitsVsCosts, HorizontalBars, ImpactFeasibilityMatrix } from "@/components/charts";
import { VERDICT_VAR, ButtonLink, EmptyState, ErrorState, Metric, PageHeader, Panel, RiskBadge, Skeleton, TermLabel, VerdictBadge, VerdictMark } from "@/components/ui";

export default function Overview() {
  const router = useRouter();
  const { data, error, loading, reload } = useApi<PortfolioSummary>("/api/portfolio/summary");

  const header = (
    <PageHeader
      title="Portfolio overview"
      description="Every figure on this page is calculated by the backend from each initiative's latest base-case evaluation."
      actions={<>
        <ExportButtons base="/api/portfolio" label="Portfolio" disabled={!data?.evaluated_initiatives} />
        <ButtonLink href="/initiatives/new" variant="primary"><Plus className="size-4" /> New initiative</ButtonLink>
      </>}
    />
  );

  if (error) return <>{header}<ErrorState messages={error.messages} onRetry={reload} /></>;
  if (loading && !data) return <>{header}<DashboardSkeleton /></>;
  if (!data) return null;

  if (data.evaluated_initiatives === 0) {
    return (
      <>
        {header}
        <EmptyState title="No evaluated initiatives yet"
          action={<ButtonLink href="/initiatives/new" variant="primary">Add an initiative</ButtonLink>}>
          The dashboard fills in once at least one initiative has been scored, given financial assumptions and evaluated.
          {data.total_initiatives > 0 && ` You have ${data.total_initiatives} initiative(s) waiting for evaluation.`}
        </EmptyState>
      </>
    );
  }

  const horizonText = data.horizons_years.length === 1 ? `${data.horizons_years[0]}-year horizon` : `horizons of ${data.horizons_years.join(", ")} years`;
  const maxDist = Math.max(...data.recommendation_distribution.map((d) => d.count), 1);

  return (
    <>
      {header}

      <section aria-label="Key figures" className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-rule bg-rule sm:grid-cols-3 xl:grid-cols-6">
        {[
          <Metric key="n" label="AI initiatives" value={data.total_initiatives}
            sub={data.not_evaluated ? `${data.evaluated_initiatives} evaluated, ${data.not_evaluated} not yet` : "All evaluated"} />,
          <Metric key="inv" label="Projected investment" value={money(data.total_investment, { compact: true })} sub="One-time implementation cost" />,
          <Metric key="ben" label="Annual benefits" value={money(data.annual_benefit, { compact: true })}
            sub={`Less ${money(data.annual_operating_cost, { compact: true })} a year to operate`} />,
          <Metric key="roi" label="Portfolio ROI" term="portfolioRoi" value={pct(data.portfolio_roi)} tone={data.portfolio_roi === null ? "muted" : data.portfolio_roi < 0 ? "neg" : undefined}
            sub={data.portfolio_roi_note ?? `NPV ${money(data.portfolio_npv, { compact: true })} over ${horizonText}`} />,
          <Metric key="score" label="Average opportunity score" term="score" value={num(data.average_score)} sub="Out of 100" />,
          <Metric key="risk" label="High-risk initiatives" term="severity" value={data.high_risk.length} sub="Unresolved high or critical risk" />,
        ].map((m, i) => <div key={i} className="bg-panel px-4 py-3.5">{m}</div>)}
      </section>

      {(data.stale_evaluations > 0 || data.incomplete_financials > 0) && (
        <p className="mt-3 text-[12.5px] text-ink-2">
          {data.stale_evaluations > 0 && <><TermLabel k="stale">{data.stale_evaluations} evaluation(s) are stale</TermLabel>. </>}
          {data.incomplete_financials > 0 && `${data.incomplete_financials} evaluation(s) have incomplete financial assumptions. `}
          <Link href="/initiatives" className="text-accent underline underline-offset-2">Review in the inventory</Link>
        </p>
      )}

      <div className="mt-6 grid gap-5 xl:grid-cols-[1.65fr_1fr]">
        <Panel title="Business impact versus technical feasibility" aside="Select a point to open it">
          <ImpactFeasibilityMatrix points={data.matrix} onSelect={(id) => router.push(`/initiatives/${id}`)} />
        </Panel>

        <div className="flex flex-col gap-5">
          <Panel title="Recommendations">
            <ul className="flex flex-col gap-2.5">
              {data.recommendation_distribution.map((d) => (
                <li key={d.status} className="grid grid-cols-[120px_1fr_24px] items-center gap-3">
                  <span className="flex items-center gap-1.5"><VerdictMark verdict={d.status} /> {d.status}</span>
                  <span className="h-2.5 rounded-full bg-sunk ring-1 ring-rule">
                    <span className="block h-full rounded-full" style={{ width: `${(d.count / maxDist) * 100}%`, background: VERDICT_VAR[d.status] }} />
                  </span>
                  <span className="text-right font-semibold">{d.count}</span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="High-risk initiatives" aside={`${data.high_risk.length} of ${data.evaluated_initiatives}`}>
            {data.high_risk.length === 0 ? <p className="text-ink-2">No evaluated initiative has an unresolved high or critical risk.</p> : (
              <ul className="divide-y divide-rule">
                {data.high_risk.sort((a, b) => (a.risk_level === "Critical" ? -1 : b.risk_level === "Critical" ? 1 : 0)).map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                    <Link href={`/initiatives/${r.id}`} className="hover:underline">{r.name}</Link>
                    <RiskBadge level={r.risk_level} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.65fr_1fr]">
        <Panel title="Top-ranked opportunities" bodyClass="p-0 overflow-x-auto">
          <table className="w-full min-w-[560px] text-[13px]">
            <thead>
              <tr className="border-b border-rule text-left text-[12px] text-ink-3">
                <th className="px-4 py-2 font-normal">Rank</th><th className="py-2 font-normal">Initiative</th>
                <th className="py-2 text-right font-normal">Score</th><th className="py-2 text-right font-normal">NPV</th>
                <th className="px-4 py-2 font-normal">Recommendation</th>
              </tr>
            </thead>
            <tbody>
              {data.top_ranked.map((t, i) => (
                <tr key={t.id} className="border-b border-rule last:border-0 hover:bg-sunk">
                  <td className="px-4 py-2.5 text-ink-3">{i + 1}</td>
                  <td className="py-2.5"><Link href={`/initiatives/${t.id}`} className="font-medium hover:underline">{t.name}</Link>
                    <div className="text-[12px] text-ink-3">{t.department}</div></td>
                  <td className="py-2.5 text-right font-semibold">{t.score.toFixed(1)}</td>
                  <td className={`py-2.5 text-right ${t.npv != null && t.npv < 0 ? "text-neg" : ""}`}>{money(t.npv ?? null, { compact: true })}</td>
                  <td className="px-4 py-2.5"><VerdictBadge verdict={t.recommendation} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel title="Investment by department">
          <HorizontalBars data={data.investment_by_department} labelKey="department" valueKey="investment" />
        </Panel>
      </div>

      <Panel className="mt-5" title="Financial benefits versus costs" aside={`Totals over each initiative's ${horizonText}`}>
        <BenefitsVsCosts data={data.benefits_vs_costs} />
        <p className="mt-2 text-[12px] text-ink-3">Costs include the one-time investment plus operating costs from go-live. Benefits are undiscounted; see NPV for the time value of money.</p>
      </Panel>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy>
      <Skeleton className="h-[86px] w-full" />
      <div className="grid gap-5 xl:grid-cols-[1.65fr_1fr]"><Skeleton className="h-[400px]" /><Skeleton className="h-[400px]" /></div>
    </div>
  );
}
