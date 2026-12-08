"use client";

// Chart conventions (from the data-viz method used across the app):
// * one y-axis per chart; recessive grid and axes in text tokens
// * series colours: blue = benefits / net cash, orange = costs / cumulative
// * verdicts use a validated one-hue ordinal ramp PLUS a shape, and points are labelled by name
// * every chart has hover tooltips and a table alternative nearby or in the page

import { useEffect, useMemo, useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Legend, Line, ReferenceArea, ReferenceLine,
  ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts";
import type { MatrixPoint, Recommendation, YearRow } from "@/lib/types";
import { money } from "@/lib/format";
import { VERDICT_VAR, VerdictMark } from "./ui";

const tooltipStyle = {
  contentStyle: { background: "var(--panel)", border: "1px solid var(--rule-strong)", borderRadius: 6, fontSize: 12.5, color: "var(--ink)" },
  labelStyle: { color: "var(--ink)", fontWeight: 600, marginBottom: 4 },
  itemStyle: { color: "var(--ink-2)", padding: 0 },
  cursor: { fill: "var(--sunk)" },
};

const SHAPES: Record<Recommendation, "circle" | "diamond" | "triangle" | "square"> = {
  Pursue: "circle", "Pilot first": "diamond", Reassess: "triangle", "Do not pursue": "square",
};
const VERDICTS: Recommendation[] = ["Pursue", "Pilot first", "Reassess", "Do not pursue"];

export function VerdictLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-2" aria-label="Recommendation legend">
      {VERDICTS.map((v) => (
        <li key={v} className="flex items-center gap-1.5"><VerdictMark verdict={v} /> {v}</li>
      ))}
    </ul>
  );
}

const M = { top: 12, right: 24, bottom: 28, left: 4 };
const Y_AXIS_W = 36;
const X_AXIS_H = 30;
const DOMAIN: [number, number] = [0.5, 10.5];

type Rect = { x: number; y: number; w: number; h: number };
const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

function wrap(name: string, max = 20): string[] {
  const words = name.split(" ");
  const lines: string[] = [""];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if (cur && (cur + " " + w).length > max) lines.push(w);
    else lines[lines.length - 1] = cur ? `${cur} ${w}` : w;
  }
  return lines.length > 2 ? [lines[0], lines.slice(1).join(" ")] : lines;
}

/** Greedy label placement: try right, left, below, above; keep the first that collides with nothing. */
function placeLabels(points: MatrixPoint[], width: number, height: number) {
  const x0 = M.left + Y_AXIS_W, x1 = width - M.right, y0 = M.top, y1 = height - M.bottom - X_AXIS_H;
  const sx = (v: number) => x0 + ((v - DOMAIN[0]) / (DOMAIN[1] - DOMAIN[0])) * (x1 - x0);
  const sy = (v: number) => y1 - ((v - DOMAIN[0]) / (DOMAIN[1] - DOMAIN[0])) * (y1 - y0);
  const pos = points.map((p) => ({ p, px: sx(p.technical_feasibility!), py: sy(p.business_impact!) }));
  const marks: Rect[] = pos.map(({ px, py }) => ({ x: px - 6, y: py - 6, w: 12, h: 12 }));
  const placed: Rect[] = [];
  return pos.map(({ p, px, py }) => {
    const lines = wrap(p.name);
    const w = Math.max(...lines.map((l) => l.length)) * 6.2 + 4, h = lines.length * 13;
    const cands: (Rect & { align: "left" | "right" | "center" })[] = [
      { x: px + 9, y: py - h / 2, w, h, align: "left" },
      { x: px - 9 - w, y: py - h / 2, w, h, align: "right" },
      { x: px - w / 2, y: py + 8, w, h, align: "center" },
      { x: px - w / 2, y: py - 8 - h, w, h, align: "center" },
    ];
    let best = cands[0], bestCost = Infinity;
    for (const c of cands) {
      const outside = c.x < x0 || c.x + c.w > x1 + 20 || c.y < 0 || c.y + c.h > y1 ? 1e6 : 0;
      const cost = outside + [...placed, ...marks].reduce((a, r) => a + overlap(c, r), 0);
      if (cost < bestCost) { best = c; bestCost = cost; }
      if (cost === 0) break;
    }
    placed.push(best);
    return { id: p.id, lines, ...best };
  });
}

/** Business impact (y) vs technical feasibility (x), both on the favourable 1-10 scale. */
export function ImpactFeasibilityMatrix({ points, onSelect, height = 340 }: { points: MatrixPoint[]; onSelect?: (id: string) => void; height?: number }) {
  const data = points.filter((p) => p.business_impact != null && p.technical_feasibility != null);
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  // Below ~560px there is not enough room for inline names: show a key under the chart instead.
  const narrow = width > 0 && width < 560;
  const labels = useMemo(() => (width && !narrow ? placeLabels(data, width, height) : []), [data, width, height, narrow]);

  return (
    <div>
      <div ref={ref} className="relative">
        <ResponsiveContainer width="100%" height={height}>
          <ScatterChart margin={M}>
            <ReferenceArea x1={5.5} x2={10.5} y1={5.5} y2={10.5} fill="var(--accent-soft)" fillOpacity={0.55} stroke="none" ifOverflow="hidden" />
            <CartesianGrid stroke="var(--grid)" />
            <XAxis type="number" dataKey="technical_feasibility" domain={DOMAIN} ticks={[1, 3, 5, 7, 9]} name="Technical feasibility" height={X_AXIS_H}
              label={{ value: "Technical feasibility (1–10)", position: "insideBottom", offset: -16 }} allowDataOverflow />
            <YAxis type="number" dataKey="business_impact" domain={DOMAIN} ticks={[1, 3, 5, 7, 9]} name="Business impact" width={Y_AXIS_W}
              label={{ value: "Business impact", angle: -90, position: "insideLeft", offset: 14 }} allowDataOverflow />
            <ZAxis range={[90, 90]} />
            <Tooltip {...tooltipStyle} cursor={{ strokeDasharray: "3 3", stroke: "var(--rule-strong)" }}
              content={({ payload }) => {
                const p = payload?.[0]?.payload as MatrixPoint | undefined;
                if (!p) return null;
                return (
                  <div style={tooltipStyle.contentStyle} className="p-2.5">
                    <div className="font-semibold">{p.name}</div>
                    <div className="text-ink-2">Impact {p.business_impact}/10, feasibility {p.technical_feasibility}/10</div>
                    <div className="text-ink-2">Score {p.score.toFixed(1)}: {p.recommendation}</div>
                    {p.investment != null && <div className="text-ink-2">Investment {money(p.investment)}</div>}
                  </div>
                );
              }} />
            {VERDICTS.map((v) => (
              <Scatter key={v} name={v} data={data.filter((p) => p.recommendation === v)} shape={SHAPES[v]} fill={VERDICT_VAR[v]}
                stroke="var(--panel)" strokeWidth={2} isAnimationActive={false}
                onClick={(d) => onSelect?.((d as unknown as { payload: MatrixPoint }).payload.id)} style={{ cursor: onSelect ? "pointer" : undefined }} />
            ))}
          </ScatterChart>
        </ResponsiveContainer>
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {labels.map((l) => (
            <span key={l.id} className="absolute text-[11.5px] leading-[13px] whitespace-nowrap text-ink-2"
              style={{ left: l.x, top: l.y, width: l.w, textAlign: l.align }}>
              {l.lines.map((t, i) => <span key={i} className="block">{t}</span>)}
            </span>
          ))}
        </div>
      </div>
      {narrow && (
        <ul className="mt-1 mb-2 flex flex-col gap-1 text-[12.5px]">
          {data.map((p) => (
            <li key={p.id} className="flex items-center gap-2">
              {p.recommendation && <VerdictMark verdict={p.recommendation} />}
              <span className="flex-1">{p.name}</span>
              <span className="text-ink-3">impact {p.business_impact}, feasibility {p.technical_feasibility}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
        <VerdictLegend />
        <span className="text-[12px] text-ink-3">Shaded: high impact and high feasibility</span>
      </div>
    </div>
  );
}

export function HorizontalBars({ data, valueKey, labelKey, color = "var(--series-1)", height, format = (v: number) => money(v, { compact: true }) }: {
  data: Record<string, unknown>[]; valueKey: string; labelKey: string; color?: string; height?: number; format?: (v: number) => string;
}) {
  const h = height ?? Math.max(120, data.length * 34 + 20);
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 64, bottom: 0, left: 0 }} barCategoryGap={8}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey={labelKey} width={140} tickLine={false} axisLine={false} />
        <Tooltip {...tooltipStyle} formatter={(v) => format(Number(v))} />
        <Bar dataKey={valueKey} fill={color} radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false}>
          <LabelList dataKey={valueKey} position="right" formatter={(v: unknown) => format(Number(v))} style={{ fill: "var(--ink-2)", fontSize: 12 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function BenefitsVsCosts({ data }: { data: { name: string; horizon_benefits: number; horizon_costs: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(220, data.length * 46 + 50)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barGap={2} barCategoryGap={10}>
        <CartesianGrid horizontal={false} stroke="var(--grid)" />
        <XAxis type="number" tickFormatter={(v) => money(v, { compact: true })} />
        <YAxis type="category" dataKey="name" width={170} tickLine={false} axisLine={false} />
        <Tooltip {...tooltipStyle} formatter={(v) => money(Number(v))} />
        <Legend verticalAlign="top" align="left" iconType="square" height={28} wrapperStyle={{ fontSize: 12 }} />
        <Bar name="Benefits over horizon" dataKey="horizon_benefits" fill="var(--series-1)" radius={[0, 3, 3, 0]} maxBarSize={14} isAnimationActive={false} />
        <Bar name="Costs over horizon (investment + operating)" dataKey="horizon_costs" fill="var(--series-2)" radius={[0, 3, 3, 0]} maxBarSize={14} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Annual net cash flow bars (including year 0 investment) with the cumulative position as a line. */
export function CashFlowChart({ cashFlows, projection, horizon }: { cashFlows: number[]; projection: YearRow[]; horizon: number }) {
  const data = cashFlows.map((cf, t) => ({
    year: `Y${t}`,
    net: cf,
    cumulative: t === 0 ? cf : projection[t - 1]?.cumulative_cash_flow,
  })).slice(0, horizon + 1);
  return (
    <ResponsiveContainer width="100%" height={300}>
      <ComposedChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 8 }}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="year" tickLine={false} />
        <YAxis tickFormatter={(v) => money(v, { compact: true })} width={64} />
        <ReferenceLine y={0} stroke="var(--ink-3)" />
        <Tooltip {...tooltipStyle} formatter={(v) => money(Number(v))} />
        <Legend verticalAlign="top" align="left" height={28} wrapperStyle={{ fontSize: 12 }} />
        <Bar name="Net cash flow in year" dataKey="net" fill="var(--series-1)" maxBarSize={36} radius={[4, 4, 0, 0]} isAnimationActive={false}>
          {data.map((d, i) => <Cell key={i} fill="var(--series-1)" fillOpacity={d.net < 0 ? 0.45 : 1} />)}
        </Bar>
        <Line name="Cumulative position" dataKey="cumulative" stroke="var(--series-2)" strokeWidth={2} dot={{ r: 4, fill: "var(--series-2)", stroke: "var(--panel)", strokeWidth: 2 }} isAnimationActive={false} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
