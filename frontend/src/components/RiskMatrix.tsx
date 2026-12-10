import type { AssessedRisk } from "@/lib/types";
import { cx } from "./ui";

const bandVar = (sev: number) => (sev >= 15 ? "--s-critical" : sev >= 10 ? "--s-serious" : sev >= 5 ? "--s-warning" : "--s-good");

/** 5x5 probability x impact grid. Cell tint shows the severity band; the table beside it is the accessible equivalent. */
export function RiskMatrix({ risks }: { risks: AssessedRisk[] }) {
  return (
    <div className="flex gap-2" aria-hidden>
      <div className="flex items-center"><span className="-rotate-90 text-[11.5px] whitespace-nowrap text-ink-3">Probability</span></div>
      <div className="flex-1">
        <div className="grid grid-cols-5 gap-[3px]">
          {[5, 4, 3, 2, 1].map((p) => [1, 2, 3, 4, 5].map((i) => {
            const sev = p * i;
            const here = risks.filter((r) => r.probability === p && r.impact === i);
            return (
              <div key={`${p}-${i}`} className="relative min-h-[52px] rounded-[3px] p-1"
                style={{ background: `color-mix(in oklab, var(${bandVar(sev)}) ${here.length ? 30 : 12}%, var(--panel))` }}>
                <span className="absolute right-1 bottom-0.5 text-[10px] text-ink-2">{sev}</span>
                <div className="flex flex-col gap-0.5">
                  {here.map((r) => (
                    <span key={r.category} className={cx("rounded-[2px] bg-panel px-1 py-px text-[10.5px] leading-[13px] ring-1 ring-rule-strong",
                      r.status === "resolved" && "text-ink-3 line-through")} title={`${r.name}: ${r.status}`}>{r.name}</span>
                  ))}
                </div>
              </div>
            );
          }))}
        </div>
        <div className="mt-1 grid grid-cols-5 text-center text-[10.5px] text-ink-3">{[1, 2, 3, 4, 5].map((n) => <span key={n}>{n}</span>)}</div>
        <div className="text-center text-[11.5px] text-ink-3">Impact</div>
      </div>
    </div>
  );
}
