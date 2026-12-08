"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { useApi } from "@/lib/api";
import type { CompareItem, InitiativeList } from "@/lib/types";
import { money, pct, years } from "@/lib/format";
import { ImpactFeasibilityMatrix } from "@/components/charts";
import { cx, EmptyState, ErrorState, inputClass, Loading, PageHeader, Panel, RiskBadge, TermLabel, VerdictBadge } from "@/components/ui";

type Row = { key: string; name: string; label: ReactNode; get: (c: CompareItem) => number | null | undefined; fmt: (v: number | null | undefined, c: CompareItem) => ReactNode; better?: "high" | "low" };

const RISK_RANK: Record<string, number> = { None: 0, Low: 1, Medium: 2, High: 3, Critical: 4 };
const REC_RANK: Record<string, number> = { Pursue: 4, "Pilot first": 3, Reassess: 2, "Do not pursue": 1 };

const ROWS: Row[] = [
  { key: "recommendation", name: "Recommendation", label: "Recommendation", get: (c) => (c.recommendation ? REC_RANK[c.recommendation] : null), fmt: (_, c) => <VerdictBadge verdict={c.recommendation} stale={c.stale} />, better: "high" },
  { key: "score", name: "Weighted score", label: <TermLabel k="score">Weighted score</TermLabel>, get: (c) => c.score, fmt: (v) => (v == null ? "n/a" : v.toFixed(1)), better: "high" },
  { key: "investment", name: "Investment", label: "Investment", get: (c) => c.investment, fmt: (v) => money(v), better: "low" },
  { key: "annual_benefit", name: "Annual benefits", label: "Annual benefits", get: (c) => c.annual_benefit, fmt: (v) => money(v), better: "high" },
  { key: "npv", name: "NPV", label: <TermLabel k="npv">NPV</TermLabel>, get: (c) => c.npv, fmt: (v) => money(v), better: "high" },
  { key: "roi", name: "ROI", label: <TermLabel k="roi">ROI</TermLabel>, get: (c) => c.roi, fmt: (v) => pct(v), better: "high" },
  { key: "irr", name: "IRR", label: <TermLabel k="irr">IRR</TermLabel>, get: (c) => c.irr, fmt: (v) => pct(v, 1), better: "high" },
  { key: "payback", name: "Payback", label: <TermLabel k="payback">Payback</TermLabel>, get: (c) => c.payback_years, fmt: (v) => years(v), better: "low" },
  { key: "risk", name: "Highest open risk", label: "Highest open risk", get: (c) => (c.risk_level ? RISK_RANK[c.risk_level] : null), fmt: (_, c) => <RiskBadge level={c.risk_level} />, better: "low" },
  { key: "severity", name: "Average risk severity", label: <TermLabel k="severity">Average risk severity</TermLabel>, get: (c) => c.average_risk_severity, fmt: (v) => (v == null ? "n/a" : `${v.toFixed(1)} / 25`), better: "low" },
];

function Compare() {
  const router = useRouter();
  const ids = (useSearchParams().get("ids") ?? "").split(",").filter(Boolean);
  const list = useApi<InitiativeList>("/api/initiatives?page_size=100&sort=score&order=desc");
  const cmp = useApi<{ items: CompareItem[] }>(ids.length >= 2 ? `/api/portfolio/compare?ids=${ids.join(",")}` : null);
  const [rankBy, setRankBy] = useState("score");
  const [hover, setHover] = useState<string | null>(null);

  const setIds = (next: string[]) => router.replace(next.length ? `/compare?ids=${next.join(",")}` : "/compare");

  const items = useMemo(() => {
    const it = (cmp.data?.items ?? []).filter((c) => ids.includes(c.id));
    const row = ROWS.find((r) => r.key === rankBy) ?? ROWS[1];
    return [...it].sort((a, b) => {
      const va = row.get(a), vb = row.get(b);
      if (va == null) return 1; if (vb == null) return -1;
      return row.better === "low" ? va - vb : vb - va;
    });
  }, [cmp.data, rankBy, ids.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const best = (row: Row) => {
    const vals = items.map((c) => row.get(c)).filter((v): v is number => v != null);
    if (vals.length < 2 || new Set(vals).size === 1) return null;
    return row.better === "low" ? Math.min(...vals) : Math.max(...vals);
  };
  const criteria = items[0]?.criteria ?? [];

  return (
    <>
      <PageHeader title="Compare opportunities" description="Put two to six initiatives side by side. The best value in each row is marked; columns follow the ranking you choose." />

      <Panel title="Initiatives in this comparison" aside={`${ids.length} of 6 selected`} className="mb-5">
        <div className="flex flex-wrap items-center gap-2">
          {ids.map((id) => {
            const name = list.data?.items.find((i) => i.id === id)?.name ?? cmp.data?.items.find((i) => i.id === id)?.name ?? "…";
            return (
              <span key={id} className="inline-flex h-8 items-center gap-1 rounded-[5px] border border-rule-strong bg-sunk pr-1 pl-2.5 text-[13px]">
                {name}
                <button aria-label={`Remove ${name}`} onClick={() => setIds(ids.filter((x) => x !== id))} className="rounded p-1 hover:bg-panel"><X className="size-3.5" /></button>
              </span>
            );
          })}
          {ids.length < 6 && list.data && (
            <select aria-label="Add an initiative" className={cx(inputClass, "w-auto!")} value="" onChange={(e) => e.target.value && setIds([...ids, e.target.value])}>
              <option value="">Add an initiative…</option>
              {list.data.items.filter((i) => !ids.includes(i.id)).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          )}
        </div>
      </Panel>

      {ids.length < 2 ? (
        <EmptyState title="Choose at least two initiatives" action={list.data && list.data.items.length >= 2 &&
          <button className="text-accent underline" onClick={() => setIds(list.data!.items.slice(0, 3).map((i) => i.id))}>Compare the top three by score</button>}>
          Add initiatives above, or select rows in the <Link href="/initiatives" className="underline">inventory</Link> and choose Compare.
        </EmptyState>
      ) : cmp.error ? <ErrorState messages={cmp.error.messages} onRetry={cmp.reload} /> : !cmp.data ? <Loading label="Comparing" /> : (
        <>
          <div className="mb-3 flex items-center gap-2 text-[13px]">
            <label htmlFor="rank" className="whitespace-nowrap text-ink-2">Order columns by</label>
            <select id="rank" className={cx(inputClass, "w-auto!")} value={rankBy} onChange={(e) => setRankBy(e.target.value)}>
              {ROWS.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
            </select>
          </div>

          <div className="overflow-x-auto rounded-md border border-rule bg-panel">
            <table className="w-full text-[13px]" style={{ minWidth: 200 + items.length * 170 }}>
              <caption className="sr-only">Comparison matrix</caption>
              <thead>
                <tr className="border-b border-rule-strong">
                  <th className="sticky left-0 w-[200px] bg-panel px-4 py-3 text-left text-[12px] font-normal text-ink-3">Measure</th>
                  {items.map((c) => (
                    <th key={c.id} scope="col" onMouseEnter={() => setHover(c.id)} onMouseLeave={() => setHover(null)}
                      className={cx("px-3 py-3 text-left align-bottom", hover === c.id && "bg-sunk")}>
                      <Link href={`/initiatives/${c.id}`} className="font-semibold hover:underline">{c.name}</Link>
                      <div className="text-[12px] font-normal text-ink-3">{c.department}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.some((c) => !c.evaluated) && (
                  <tr><td colSpan={items.length + 1} className="px-4 py-2 text-[12.5px] text-ink-2">Not yet evaluated: {items.filter((c) => !c.evaluated).map((c) => c.name).join(", ")}. Evaluate them to compare.</td></tr>
                )}
                {ROWS.map((row) => {
                  const b = best(row);
                  return (
                    <tr key={row.key} className={cx("border-b border-rule", rankBy === row.key && "bg-accent-soft/40")}>
                      <th scope="row" className="sticky left-0 bg-panel px-4 py-2.5 text-left font-normal text-ink-2">{row.label}</th>
                      {items.map((c) => {
                        const v = row.get(c);
                        const isBest = b !== null && v === b;
                        return (
                          <td key={c.id} onMouseEnter={() => setHover(c.id)} onMouseLeave={() => setHover(null)}
                            className={cx("px-3 py-2.5", hover === c.id && "bg-sunk", isBest && "font-semibold", typeof v === "number" && v < 0 && row.key !== "risk" && "text-neg")}>
                            {c.evaluated ? row.fmt(v, c) : <span className="text-ink-3">n/a</span>}
                            {isBest && <span className="ml-1.5 text-[11px] font-normal text-accent">best</span>}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
                <tr><td colSpan={items.length + 1} className="px-4 pt-4 pb-1 text-[12px] text-ink-3">Criterion ratings (favourable scale, 10 is best). Shading deepens with the rating.</td></tr>
                {criteria.map((cr) => (
                  <tr key={cr.key} className="border-b border-rule last:border-0">
                    <th scope="row" className="sticky left-0 bg-panel px-4 py-2 text-left font-normal text-ink-2">{cr.name} <span className="text-ink-3">({cr.weight}%)</span></th>
                    {items.map((c) => {
                      const x = c.criteria?.find((k) => k.key === cr.key);
                      return (
                        <td key={c.id} className={cx("px-3 py-1.5", hover === c.id && "bg-sunk")}>
                          {x ? <span className="inline-flex min-w-[64px] items-center justify-between gap-2 rounded-[3px] px-2 py-1"
                            style={{ background: `color-mix(in oklab, var(--accent) ${Math.round((x.favourable_score / 10) * 32)}%, var(--panel))` }}>
                            <span>{x.favourable_score}</span><span className="text-[11px] text-ink-2">{x.points.toFixed(1)} pts</span></span> : "n/a"}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {items.some((c) => c.overrides?.length) && (
                  <tr className="border-t border-rule-strong align-top">
                    <th scope="row" className="sticky left-0 bg-panel px-4 py-2.5 text-left font-normal text-ink-2">Guardrail overrides</th>
                    {items.map((c) => <td key={c.id} className="px-3 py-2.5 text-[12.5px] text-ink-2">{c.overrides?.length ? c.overrides.join(" ") : "None"}</td>)}
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Panel className="mt-5" title="Where they sit">
            <ImpactFeasibilityMatrix height={300} onSelect={(id) => router.push(`/initiatives/${id}`)} points={items.filter((c) => c.evaluated).map((c) => ({
              id: c.id, name: c.name, department: c.department, score: c.score ?? 0, investment: c.investment ?? null, recommendation: c.recommendation ?? null,
              risk_level: c.risk_level ?? null, business_impact: c.criteria?.find((k) => k.key === "business_impact")?.favourable_score ?? null,
              technical_feasibility: c.criteria?.find((k) => k.key === "technical_feasibility")?.favourable_score ?? null,
            }))} />
          </Panel>
        </>
      )}
    </>
  );
}

export default function ComparePage() {
  return <Suspense><Compare /></Suspense>;
}
