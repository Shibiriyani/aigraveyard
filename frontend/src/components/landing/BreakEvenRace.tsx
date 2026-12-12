"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { cx } from "@/components/ui";
import { money } from "@/lib/format";

// Cumulative net cash flow, years 0-5, from the engine (engine 0.2.0) for the demo's fictional samples.
// The end-to-end suite checks these against GET /api/samples so they cannot drift from the engine.
export const RACE: { name: string; payback: number | null; cum: number[] }[] = [
  { name: "Automated invoice processing", payback: 1.24, cum: [-95000, -23000, 73000, 169000, 265000, 361000] },
  { name: "AI customer support assistant", payback: 1.66, cum: [-180000, -89333, 46667, 182667, 318667, 454667] },
  { name: "Fraud detection system", payback: 1.77, cum: [-350000, -212000, 64000, 340000, 616000, 892000] },
  { name: "Supply chain optimization", payback: 3.49, cum: [-400000, -363500, -217500, -71500, 74500, 220500] },
  { name: "Intelligent document processing", payback: 3.73, cum: [-150000, -126750, -80250, -33750, 12750, 59250] },
  { name: "Employee knowledge assistant", payback: null, cum: [-120000, -124000, -130000, -136000, -142000, -148000] },
  { name: "Customer sentiment analysis", payback: null, cum: [-60000, -53812, -45562, -37312, -29062, -20812] },
  { name: "AI-powered financial forecasting", payback: null, cum: [-210000, -210000, -210000, -210000, -210000, -210000] },
];

const W = 1000, H = 460, L = 84, R = 24, T = 24, B = 50;
const Y_MIN = -450000, Y_MAX = 950000;
const x = (year: number) => L + (year / 5) * (W - L - R);
const y = (v: number) => T + ((Y_MAX - v) / (Y_MAX - Y_MIN)) * (H - T - B);
const TICKS = [-400000, 0, 400000, 800000];

export function BreakEvenRace() {
  const ref = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState(false);
  const [run, setRun] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  // Draw the lines the first time the chart scrolls into view.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setDrawn(true); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const replay = () => {
    setDrawn(false);
    setRun((r) => r + 1);
    requestAnimationFrame(() => requestAnimationFrame(() => setDrawn(true)));
  };

  return (
    <div ref={ref} className="grid grid-cols-[minmax(0,1fr)] gap-6 rounded-[20px] border border-rule bg-panel p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] text-ink-3">Cumulative net cash flow, fictional sample portfolio</span>
          <button type="button" onClick={replay} className="flex items-center gap-1.5 rounded-[8px] border border-rule-strong px-2.5 py-1.5 text-[13px] text-ink-2 hover:bg-sunk hover:text-ink">
            <RotateCcw className="size-3.5" aria-hidden /> Replay
          </button>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img"
          aria-label="Line chart of cumulative net cash flow over five years for eight sample initiatives. Five cross break-even; three never do. The list beside the chart gives each one's payback.">
          {TICKS.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--ink-3)" : "var(--grid)"} strokeWidth={t === 0 ? 1.5 : 1} strokeDasharray={t === 0 ? "6 5" : undefined} />
              <text x={L - 10} y={y(t) + 4} textAnchor="end" fontSize="17" fill="var(--ink-3)">{t === 0 ? "$0" : money(t, { compact: true })}</text>
            </g>
          ))}
          <text x={L + 10} y={y(0) - 10} textAnchor="start" fontSize="17" fontWeight="600" fill="var(--ink-2)">Break-even</text>
          {[0, 1, 2, 3, 4, 5].map((yr) => (
            <text key={yr} x={x(yr)} y={H - 14} textAnchor="middle" fontSize="17" fill="var(--ink-3)">{yr === 0 ? "Start" : `Year ${yr}`}</text>
          ))}
          {RACE.map((r, i) => {
            const pays = r.payback != null;
            const color = pays ? "var(--series-1)" : "var(--coral)";
            const dim = active != null && active !== i;
            const d = r.cum.map((v, yr) => `${yr ? "L" : "M"}${x(yr).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
            const end = r.cum[r.cum.length - 1];
            return (
              <g key={`${r.name}-${run}`} style={{ opacity: dim ? 0.15 : 1, transition: "opacity 200ms" }}
                onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}>
                <path d={d} fill="none" stroke="transparent" strokeWidth="16" />
                <path d={d} fill="none" stroke={color} strokeWidth={active === i ? 4 : 2.5} strokeLinejoin="round" strokeLinecap="round" pathLength={1}
                  style={{ strokeDasharray: 1, strokeDashoffset: drawn ? 0 : 1, transition: `stroke-dashoffset 1400ms cubic-bezier(0.3,0.7,0.2,1) ${i * 110}ms` }} />
                {pays ? (
                  <circle cx={x(r.payback!)} cy={y(0)} r={active === i ? 7 : 5} fill="var(--panel)" stroke={color} strokeWidth="3"
                    style={{ opacity: drawn ? 1 : 0, transition: `opacity 300ms ${900 + i * 110}ms` }} />
                ) : (
                  <path d={`M${x(5) - 7} ${y(end) + 8} v-8 a7 7 0 0 1 14 0 v8 z`} fill={color}
                    style={{ opacity: drawn ? 1 : 0, transition: `opacity 300ms ${1300 + i * 110}ms` }} />
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <ul className="flex flex-col gap-1" aria-label="Payback by initiative">
        {RACE.map((r, i) => (
          <li key={r.name}>
            <button type="button" onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}
              className={cx("flex w-full items-start gap-2.5 rounded-[8px] px-2 py-1.5 text-left", active === i && "bg-sunk")}>
              <span className="mt-1.5 h-[3px] w-4 shrink-0 rounded-full" style={{ background: r.payback != null ? "var(--series-1)" : "var(--coral)" }} aria-hidden />
              <span className="flex flex-col">
                <span className="text-[13px] font-medium">{r.name}</span>
                <span data-testid="race-payback" className={cx("text-[12px]", r.payback != null ? "text-ink-3" : "text-neg")}>
                  {r.payback != null ? `Breaks even at ${r.payback.toFixed(1)} years` : "Never breaks even in 5 years"}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
