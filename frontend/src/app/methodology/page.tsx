"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useApi } from "@/lib/api";
import type { Methodology, Settings } from "@/lib/types";
import { PageHeader, Panel, RiskBadge, VerdictMark } from "@/components/ui";

const SECTIONS = [
  ["principles", "Principles"], ["scoring", "Weighted scoring"], ["financials", "Financial formulas"], ["risk", "Risk and overrides"],
  ["thresholds", "Recommendation thresholds"], ["scenarios", "Scenario assumptions"], ["limits", "Model limitations"],
] as const;

function Eq({ children }: { children: ReactNode }) {
  return <div className="my-2 rounded-[6px] border border-rule bg-sunk px-3 py-2 font-display text-[16px] font-medium">{children}</div>;
}

export default function MethodologyPage() {
  const m = useApi<Methodology>("/api/methodology");
  const s = useApi<Settings>("/api/settings");
  return (
    <>
      <PageHeader title="Methodology" description="Exactly how AIgraveyard turns inputs into a recommendation. No step uses a language model; every number can be reproduced by hand." />
      <div className="grid gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="On this page" className="lg:sticky lg:top-6 lg:self-start">
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] lg:flex-col">
            {SECTIONS.map(([id, label]) => <li key={id}><a href={`#${id}`} className="text-ink-2 hover:text-ink">{label}</a></li>)}
          </ul>
          {m.data && <p className="mt-4 text-[12px] text-ink-3">Engine version {m.data.engine_version}. Each saved evaluation records the version that produced it.</p>}
        </nav>

        <article className="flex max-w-[760px] flex-col gap-6 text-[14px] leading-relaxed [&_h2]:font-display [&_h2]:text-[22px] [&_h2]:font-medium [&_p]:text-ink-2">
          <section id="principles">
            <h2>Principles</h2>
            <p>The recommendation is <strong>deterministic</strong>: the same inputs always give the same answer. It is <strong>explainable</strong>: each result lists the reasons and any override behind it. It is <strong>auditable</strong>: every evaluation saves a frozen copy of its inputs, so later edits never rewrite history. Ratings on the scorecard are human judgements; the tool makes them consistent and visible, not objective.</p>
          </section>

          <section id="scoring">
            <h2>Weighted scoring</h2>
            <p>Each of eight criteria is rated from 1 to 10. Two are rated the natural way round, where a high number is bad: implementation complexity and risk exposure. These are flipped so that a higher number is always more favourable.</p>
            <Eq>favourable = rating, or 11 − rating where lower is better</Eq>
            <Eq>points = weight × (favourable − 1) ÷ 9;  score = Σ points</Eq>
            <p>Mapping 1 to 0 and 10 to 1 makes both 0 and 100 reachable, so the score reads as a share of the best possible case. Weights must total 100%.</p>
            {s.data && (
              <table className="mt-2 w-full text-[13px]">
                <thead><tr className="text-left text-[12px] text-ink-3"><th className="pb-1.5 font-normal">Criterion</th><th className="pb-1.5 font-normal">Direction</th><th className="pb-1.5 text-right font-normal">Default weight</th><th className="pb-1.5 text-right font-normal">This workspace</th></tr></thead>
                <tbody>{s.data.criteria.map((c) => (
                  <tr key={c.key} className="border-t border-rule"><td className="py-1.5">{c.name}</td><td className="py-1.5 text-ink-2">{c.direction === "lower_is_better" ? "Lower is better" : "Higher is better"}</td>
                    <td className="py-1.5 text-right">{c.default_weight}%</td><td className="py-1.5 text-right">{c.weight}%</td></tr>))}</tbody>
              </table>
            )}
          </section>

          <section id="financials">
            <h2>Financial formulas</h2>
            <p>Year 0 is the investment. Benefits and operating costs start at go-live and are pro-rated for a partly live year. Cash flows are discounted at the end of each year.</p>
            <Eq>gross benefit = adoption × (savings × productivity + revenue × contribution margin)</Eq>
            <Eq>net cash flowₜ = (gross benefit − 12 × monthly operating cost) × share of year t that is live</Eq>
            <Eq>NPV = −investment + Σ net cash flowₜ ÷ (1 + r)ᵗ</Eq>
            <Eq>ROI = (Σ net cash flows − investment) ÷ investment</Eq>
            <p><strong>IRR</strong> is the discount rate where NPV is zero, found by bisection. It is reported only when cash flows change sign exactly once, because otherwise several valid answers can exist. <strong>Payback</strong> is interpolated within the year it occurs. <strong>Break-even</strong> solves NPV = 0 for the steady annual net benefit and for the adoption rate.</p>
            <p><strong>Revenue is not profit.</strong> A revenue impact needs a contribution margin. Without one, the revenue is left out of every figure, the evaluation is marked incomplete and the recommendation is capped at Reassess.</p>
            <p><strong>Undefined is not zero.</strong> ROI with no investment, IRR without a single sign change and payback that never happens are shown as n/a with the reason.</p>
            <p><strong>Portfolio ROI</strong> on the overview is computed from totals: (sum of net benefits − sum of investments) ÷ sum of investments. Averaging percentages would let a small project with a huge ROI outweigh a large one.</p>
          </section>

          <section id="risk">
            <h2>Risk and overrides</h2>
            <p>Each risk is scored for probability and impact from 1 to 5. Severity is their product.</p>
            {m.data && (
              <ul className="my-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">{m.data.severity_bands.map((b) => <li key={b.level} className="flex items-center gap-2"><RiskBadge level={b.level} /> <span className="text-ink-3">{b.min}–{b.max}</span></li>)}</ul>
            )}
            <p>An <strong>unresolved critical risk</strong> (open or mitigating, severity 15 or more) caps the recommendation at Reassess, however strong the score or financials. A <strong>negative NPV</strong> stops an initiative from being Pursue and caps it at Pilot first. Guardrails can only lower a recommendation, never raise it, and both can be switched off in the <Link href="/settings" className="underline">framework settings</Link>.</p>
            {m.data && (
              <details className="mt-2 rounded-md border border-rule bg-panel p-3 text-[13px]">
                <summary className="cursor-pointer font-medium">Rule-based mitigation suggestions for the ten risk categories</summary>
                <dl className="mt-2">{m.data.risk_categories.map((r) => <div key={r.key} className="border-t border-rule py-2"><dt className="font-medium">{r.name}</dt><dd className="text-ink-2">{r.mitigation}</dd></div>)}</dl>
              </details>
            )}
          </section>

          <section id="thresholds">
            <h2>Recommendation thresholds</h2>
            <p>The score sets the starting recommendation; guardrails may then lower it. These are this workspace&apos;s current thresholds:</p>
            {s.data && (
              <ul className="my-2 flex flex-col gap-1.5 text-[13.5px]">
                <li className="flex items-center gap-2"><VerdictMark verdict="Pursue" /> Pursue: {s.data.thresholds.pursue} or more</li>
                <li className="flex items-center gap-2"><VerdictMark verdict="Pilot first" /> Pilot first: {s.data.thresholds.pilot} to below {s.data.thresholds.pursue}</li>
                <li className="flex items-center gap-2"><VerdictMark verdict="Reassess" /> Reassess: {s.data.thresholds.reassess} to below {s.data.thresholds.pilot}</li>
                <li className="flex items-center gap-2"><VerdictMark verdict="Do not pursue" /> Do not pursue: below {s.data.thresholds.reassess}</li>
              </ul>
            )}
            <p>Each verdict has its own shape as well as its own shade, so it can be read without relying on colour.</p>
          </section>

          <section id="scenarios">
            <h2>Scenario assumptions</h2>
            <p>Every initiative has one base case. The optimistic and pessimistic presets adjust it as follows; both are stress tests, not forecasts, and custom scenarios can set any value.</p>
            <table className="mt-2 w-full text-[13px]">
              <thead><tr className="text-left text-[12px] text-ink-3"><th className="pb-1.5 font-normal">Lever</th><th className="pb-1.5 font-normal">Optimistic</th><th className="pb-1.5 font-normal">Pessimistic</th></tr></thead>
              <tbody>
                {[["Implementation cost", "−10%", "+25%"], ["Savings and revenue", "+20%", "−25%"], ["Operating cost", "unchanged", "+15%"],
                  ["Adoption rate", "+10 points (max 100%)", "−15 points (min 0%)"], ["Go-live delay", "unchanged", "+3 months"]].map((r) => (
                  <tr key={r[0]} className="border-t border-rule">{r.map((c, i) => <td key={i} className="py-1.5">{c}</td>)}</tr>))}
              </tbody>
            </table>
          </section>

          <section id="limits">
            <h2>Model limitations</h2>
            <ul className="list-disc pl-5 text-ink-2">
              <li>Benefit and cost estimates are entered by people; the model cannot check whether they are realistic. Use scenarios and break-even to see how sensitive the answer is.</li>
              <li>Annual periods with end-of-year discounting; no taxes, depreciation, inflation or terminal value; a single currency.</li>
              <li>Benefits are flat once live: there is no gradual adoption curve.</li>
              <li>Scorecard weights and thresholds are defaults chosen for this project, not industry standards. Organisations should set their own.</li>
              <li>The eight criteria are fixed so that scores stay comparable; criteria can be switched off with a zero weight but not added.</li>
              <li>All data in the public demo is fictional and does not describe any real company&apos;s projects or results.</li>
            </ul>
          </section>
        </article>
      </div>
    </>
  );
}
