import type { Contribution } from "@/lib/types";
import { cx } from "./ui";

/** Points earned vs points possible for each criterion. Plain HTML bars: precise and accessible. */
export function ScoreBreakdown({ contributions, showExplanation = true }: { contributions: Contribution[]; showExplanation?: boolean }) {
  return (
    <table className="w-full text-[13px]">
      <caption className="sr-only">Weighted score breakdown by criterion</caption>
      <thead>
        <tr className="text-left text-[12px] text-ink-3">
          <th className="pb-2 font-normal">Criterion</th>
          <th className="pb-2 pl-3 text-right font-normal">Rating</th>
          <th className="pb-2 pl-4 text-right font-normal">Weight</th>
          <th className="w-[38%] pb-2 pl-4 font-normal">Points earned of possible</th>
        </tr>
      </thead>
      <tbody>
        {contributions.map((c) => (
          <tr key={c.key} className={cx("border-t border-rule align-top", c.weight === 0 && "text-ink-3")}>
            <td className="py-2.5 pr-3">
              <div className="font-medium">{c.name}</div>
              {showExplanation && <div className="mt-0.5 text-[12px] text-ink-3">{c.explanation}</div>}
            </td>
            <td className="py-2.5 text-right whitespace-nowrap">
              {c.favourable_score}/10
              {c.direction === "lower_is_better" && <div className="text-[11.5px] text-ink-3">rated {c.raw_score}, flipped</div>}
            </td>
            <td className="py-2.5 pl-4 text-right">{c.weight}%</td>
            <td className="py-2.5 pl-4">
              <div className="flex items-center gap-2">
                <div className="relative h-2.5 flex-1 rounded-sm bg-sunk ring-1 ring-rule" style={{ maxWidth: `${Math.max(c.weight, 0) * 4}%` }}
                  role="img" aria-label={`${c.points.toFixed(1)} of ${c.weight} points`}>
                  <div className="absolute inset-y-0 left-0 rounded-sm bg-accent" style={{ width: c.weight ? `${(c.points / c.weight) * 100}%` : 0 }} />
                </div>
                <span className="w-[74px] shrink-0 text-right whitespace-nowrap">{c.points.toFixed(1)} / {c.weight}</span>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t border-rule-strong font-semibold">
          <td className="pt-2.5">Weighted score</td>
          <td />
          <td className="pt-2.5 text-right">100%</td>
          <td className="pt-2.5 pl-4 text-right">{contributions.reduce((a, c) => a + c.points, 0).toFixed(1)} / 100</td>
        </tr>
      </tfoot>
    </table>
  );
}
