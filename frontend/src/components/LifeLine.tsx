import { cx } from "./ui";

/**
 * A "life line" for one initiative across the evaluation horizon.
 * Neutral while it is still repaying its investment, indigo once it has paid back,
 * coral for its whole length when it never pays back within the horizon.
 * Colour is never the only signal: the caption states the payback in words.
 */
export function lifeLineCaption(paybackYears: number | null | undefined, horizon = 5, horizonKnown = true): string {
  if (paybackYears == null || paybackYears > horizon) return horizonKnown ? `Does not pay back within ${horizon} years` : "Does not pay back within its horizon";
  const y = paybackYears;
  return y < 1 ? `Pays back in ${Math.max(1, Math.round(y * 12))} months` : `Pays back in ${y.toFixed(1)} years`;
}

export function LifeLine({ paybackYears, horizon = 5, horizonKnown = true, className, showCaption = true }: {
  paybackYears: number | null | undefined;
  horizon?: number;
  /** false when the initiative's own horizon is not known here: the caption then avoids naming a year count. */
  horizonKnown?: boolean;
  className?: string;
  showCaption?: boolean;
}) {
  const pays = paybackYears != null && paybackYears <= horizon;
  const at = pays ? Math.max(0, Math.min(1, paybackYears / horizon)) * 100 : 100;
  const caption = lifeLineCaption(paybackYears, horizon, horizonKnown);
  return (
    <div className={cx("flex min-w-0 flex-col gap-1", className)}>
      <div className="relative h-2 w-full" aria-hidden>
        {pays ? (
          <>
            <div className="absolute inset-y-0 left-0 rounded-l-full bg-rule-strong" style={{ width: `calc(${at}% - 1px)` }} />
            <div className="absolute inset-y-0 right-0 rounded-r-full" style={{ left: `calc(${at}% + 1px)`, background: "var(--series-1)" }} />
            <div className="absolute -top-1 -bottom-1 w-[2px] rounded-full bg-ink" style={{ left: `calc(${at}% - 1px)` }} />
          </>
        ) : (
          <>
            <div className="absolute inset-y-0 left-0 right-3 rounded-l-full" style={{ background: "var(--coral)" }} />
            <div className="absolute top-1/2 right-0 h-[2px] w-3 -translate-y-1/2" style={{ background: "var(--coral)" }} />
          </>
        )}
      </div>
      {showCaption ? <span className="text-[12px] text-ink-3">{caption}</span> : <span className="sr-only">{caption}</span>}
    </div>
  );
}

/** Short visible label for tables: "1.2 yrs" or "Never". */
export function lifeLineShort(paybackYears: number | null | undefined, horizon = 5): string {
  return paybackYears == null || paybackYears > horizon ? "Never" : `${paybackYears.toFixed(1)} yrs`;
}
