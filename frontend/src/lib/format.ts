// Formatting. Every formatter accepts null and returns "n/a": an undefined metric is
// never rendered as 0. Callers show the reason next to "n/a" where one exists.

export const NA = "n/a";

export function money(v: number | null | undefined, opts: { compact?: boolean } = {}): string {
  if (v === null || v === undefined || Number.isNaN(v)) return NA;
  const abs = Math.abs(v);
  if (opts.compact && abs >= 1000) {
    const trim = (x: string) => x.replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
    const s = abs >= 1e6 ? `${trim((abs / 1e6).toFixed(abs >= 1e7 ? 1 : 2))}M` : `${trim((abs / 1e3).toFixed(abs >= 1e5 ? 0 : 1))}k`;
    return `${v < 0 ? "−" : ""}$${s}`;
  }
  return `${v < 0 ? "−" : ""}$${Math.round(abs).toLocaleString("en-US")}`;
}

export function pct(v: number | null | undefined, digits = 0): string {
  if (v === null || v === undefined || Number.isNaN(v)) return NA;
  const s = (Math.abs(v) * 100).toFixed(digits);
  return `${v < 0 ? "−" : ""}${s}%`;
}

export function years(v: number | null | undefined): string {
  if (v === null || v === undefined) return NA;
  return `${v.toFixed(1)} yrs`;
}

export function num(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined) return NA;
  return v.toFixed(digits);
}

export function date(iso: string | null | undefined): string {
  if (!iso) return "Never";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

export function signClass(v: number | null | undefined): string {
  if (v === null || v === undefined) return "text-ink-3";
  return v < 0 ? "text-neg" : "";
}
