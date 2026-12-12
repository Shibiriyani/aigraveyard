"use client";

import Link from "next/link";
import { AlertTriangle, CircleAlert, Info, Loader2, OctagonAlert, ShieldCheck } from "lucide-react";
import { useId, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import type { Recommendation, RiskLevel } from "@/lib/types";
import { GLOSSARY } from "@/lib/glossary";
import { NA } from "@/lib/format";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

// ---- Layout --------------------------------------------------------------------

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-5">
      <div className="max-w-3xl">
        <h1 className="font-display text-[30px] leading-tight font-medium tracking-[-0.01em]">{title}</h1>
        {description && <p className="mt-1.5 text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({ title, aside, children, className, bodyClass }: {
  title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; bodyClass?: string;
}) {
  return (
    <section className={cx("min-w-0 rounded-[14px] border border-rule bg-panel", className)}>
      {title && (
        <div className="flex items-baseline justify-between gap-3 border-b border-rule px-5 py-3">
          <h2 className="font-display text-[15px] font-semibold tracking-[-0.01em]">{title}</h2>
          {aside && <div className="text-[12.5px] text-ink-3">{aside}</div>}
        </div>
      )}
      <div className={cx("p-5", bodyClass)}>{children}</div>
    </section>
  );
}

// ---- Buttons ---------------------------------------------------------------------

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-ink border-accent hover:opacity-90",
  secondary: "bg-panel text-ink border-rule-strong hover:bg-sunk",
  ghost: "bg-transparent text-ink-2 border-transparent hover:bg-sunk hover:text-ink",
  danger: "bg-panel text-neg border-rule-strong hover:bg-sunk",
};

export function Button({ variant = "secondary", busy, className, children, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      className={cx("inline-flex h-8 items-center gap-1.5 rounded-[8px] border px-3 text-[13px] font-medium whitespace-nowrap",
        "disabled:cursor-not-allowed disabled:opacity-50", variants[variant], className)}
    >
      {busy && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function ButtonLink({ href, variant = "secondary", children, className }: { href: string; variant?: Variant; children: ReactNode; className?: string }) {
  return (
    <Link href={href} className={cx("inline-flex h-8 items-center gap-1.5 rounded-[8px] border px-3 text-[13px] font-medium whitespace-nowrap", variants[variant], className)}>
      {children}
    </Link>
  );
}

// ---- Verdicts & risk ----------------------------------------------------------------

export const VERDICT_VAR: Record<Recommendation, string> = {
  Pursue: "var(--v-pursue)", "Pilot first": "var(--v-pilot)", Reassess: "var(--v-reassess)", "Do not pursue": "var(--v-dnp)",
};

/** Verdict marker: shape is the secondary encoding (circle, diamond, triangle, headstone). */
export function VerdictMark({ verdict, size = 10 }: { verdict: Recommendation; size?: number }) {
  const fill = VERDICT_VAR[verdict];
  const s = size;
  return (
    <svg width={s} height={s} viewBox="0 0 10 10" aria-hidden className="shrink-0">
      {verdict === "Pursue" && <circle cx="5" cy="5" r="4.5" fill={fill} />}
      {verdict === "Pilot first" && <path d="M5 0.3 9.7 5 5 9.7 0.3 5Z" fill={fill} />}
      {verdict === "Reassess" && <path d="M5 0.6 9.6 9.4H0.4Z" fill={fill} />}
      {verdict === "Do not pursue" && <path d="M1.2 9.6V4.2A3.8 3.8 0 0 1 8.8 4.2V9.6Z" fill={fill} />}
    </svg>
  );
}

export function VerdictBadge({ verdict, stale }: { verdict: Recommendation | null | undefined; stale?: boolean }) {
  if (!verdict) return <span className="text-ink-3">Not evaluated</span>;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <VerdictMark verdict={verdict} />
      <span className="font-medium">{verdict}</span>
      {stale && <Term k="stale"><span className="text-[11.5px] text-ink-3 underline decoration-dotted underline-offset-2">stale</span></Term>}
    </span>
  );
}

const RISK_STYLE: Record<RiskLevel, { color: string; Icon: typeof Info }> = {
  None: { color: "var(--ink-3)", Icon: ShieldCheck },
  Low: { color: "var(--s-good)", Icon: ShieldCheck },
  Medium: { color: "var(--s-warning)", Icon: Info },
  High: { color: "var(--s-serious)", Icon: AlertTriangle },
  Critical: { color: "var(--s-critical)", Icon: OctagonAlert },
};

export function RiskBadge({ level }: { level: RiskLevel | null | undefined }) {
  if (!level) return <span className="text-ink-3">{NA}</span>;
  const { color, Icon } = RISK_STYLE[level];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Icon className="size-3.5" style={{ color }} aria-hidden strokeWidth={2.25} />
      <span>{level === "None" ? "No open risks" : level}</span>
    </span>
  );
}

export function SampleTag() {
  return (
    <span title="Fictional sample data" className="rounded-[5px] border border-rule-strong px-1 py-px text-[11px] text-ink-3">
      Sample
    </span>
  );
}

// ---- Tooltip / glossary -----------------------------------------------------------------

export function Term({ k, text, children }: { k?: keyof typeof GLOSSARY; text?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const body = text ?? (k ? GLOSSARY[k] : "");
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" aria-describedby={open ? id : undefined} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)} className="cursor-help text-left">
        {children}
      </button>
      {open && (
        <span role="tooltip" id={id} className="absolute top-full left-0 z-50 mt-1.5 w-72 rounded-md border border-rule-strong bg-panel p-3 text-[12.5px] leading-snug font-normal text-ink-2 normal-case">
          {body}
        </span>
      )}
    </span>
  );
}

export function TermLabel({ k, children }: { k: keyof typeof GLOSSARY; children: ReactNode }) {
  return (
    <Term k={k}>
      <span className="border-b border-dotted border-ink-3">{children}</span>
    </Term>
  );
}

// ---- Metric ------------------------------------------------------------------------------

export function Metric({ label, value, sub, tone, term }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "neg" | "muted"; term?: keyof typeof GLOSSARY }) {
  return (
    <div className="min-w-0">
      <div className="text-[12.5px] text-ink-2">{term ? <TermLabel k={term}>{label}</TermLabel> : label}</div>
      <div className={cx("num mt-1 font-display text-[24px] leading-tight font-semibold tracking-[-0.02em]", tone === "neg" && "text-neg", tone === "muted" && "text-ink-3")}>{value}</div>
      {sub && <div className="mt-0.5 text-[12px] text-ink-3">{sub}</div>}
    </div>
  );
}

// ---- States --------------------------------------------------------------------------------

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 py-10 text-ink-3">
      <Loader2 className="size-4 animate-spin" aria-hidden /> {label}…
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded bg-sunk", className)} aria-hidden />;
}

export function ErrorState({ messages, onRetry }: { messages: string[]; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-md border border-rule-strong bg-panel p-4">
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-neg" aria-hidden />
      <div className="flex-1">
        {messages.map((m, i) => <p key={i}>{m}</p>)}
        {onRetry && <Button className="mt-3" onClick={onRetry}>Try again</Button>}
      </div>
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-md border border-dashed border-rule-strong px-5 py-8">
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-prose text-ink-2">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function FormErrors({ messages }: { messages: string[] | null }) {
  if (!messages?.length) return null;
  return (
    <div role="alert" className="rounded-md border border-neg/40 bg-panel p-3 text-[13px]">
      <p className="font-medium text-neg">Fix these before continuing:</p>
      <ul className="mt-1 list-disc pl-5 text-ink-2">{messages.map((m, i) => <li key={i}>{m}</li>)}</ul>
    </div>
  );
}

// ---- Form fields ------------------------------------------------------------------------------

export function Field({ label, hint, error, children, htmlFor, term }: {
  label: string; hint?: ReactNode; error?: string; children: ReactNode; htmlFor: string; term?: keyof typeof GLOSSARY;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="flex items-center gap-1.5">
        <label htmlFor={htmlFor} className="text-[13px] font-medium">{label}</label>
        {term && <Term k={term}><Info className="size-3.5 text-ink-3" aria-label={`About ${label}`} /></Term>}
      </span>
      {children}
      {hint && !error && <p className="text-[12px] text-ink-3">{hint}</p>}
      {error && <p className="text-[12px] text-neg">{error}</p>}
    </div>
  );
}

export const inputClass =
  "h-9 w-full rounded-[8px] border border-rule-strong bg-panel px-2.5 text-[13.5px] text-ink placeholder:text-ink-3 aria-[invalid=true]:border-neg";
export const textareaClass =
  "min-h-[84px] w-full rounded-[8px] border border-rule-strong bg-panel px-2.5 py-2 text-[13.5px] text-ink placeholder:text-ink-3 aria-[invalid=true]:border-neg";

export function Segmented<T extends string | number>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-[8px] border border-rule-strong bg-panel p-0.5">
      {options.map((o) => (
        <button key={String(o.value)} role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cx("h-7 rounded-[6px] px-2.5 text-[12.5px]", value === o.value ? "bg-ink text-page font-medium" : "text-ink-2 hover:text-ink")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
