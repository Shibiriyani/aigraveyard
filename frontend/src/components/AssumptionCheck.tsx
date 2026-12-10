"use client";

import Link from "next/link";
import { AlertTriangle, CircleAlert, Info } from "lucide-react";
import { useApi } from "@/lib/api";
import { ErrorState, Panel } from "./ui";

interface Finding { severity: "required" | "warning" | "info"; code: string; message: string; field: string | null }

const ICON = {
  required: { Icon: CircleAlert, color: "var(--s-critical)", label: "Required" },
  warning: { Icon: AlertTriangle, color: "var(--s-serious)", label: "Check" },
  info: { Icon: Info, color: "var(--ink-3)", label: "Note" },
};

/** Deterministic, rule-based review of the inputs. No AI involved; always available. */
export function AssumptionCheck({ id }: { id: string }) {
  const { data, error, reload } = useApi<{ findings: Finding[] }>(`/api/initiatives/${id}/review`);
  return (
    <Panel title="Assumption check" aside="Rule-based, not AI">
      {error && <ErrorState messages={error.messages} onRetry={reload} />}
      {data && (data.findings.length === 0 ? <p className="text-ink-2">No issues found in the inputs.</p> : (
        <ul className="flex flex-col gap-2 text-[13px]">
          {data.findings.map((f) => {
            const { Icon, color, label } = ICON[f.severity];
            return (
              <li key={f.code + f.message} className="flex gap-2">
                <Icon className="mt-0.5 size-4 shrink-0" style={{ color }} aria-hidden />
                <span><span className="font-medium">{label}:</span> {f.message}</span>
              </li>
            );
          })}
        </ul>
      ))}
      <p className="mt-3 text-[12px] text-ink-3">These checks flag common weaknesses in AI business cases. <Link className="underline" href={`/initiatives/${id}/edit?step=3`}>Edit the assumptions</Link>.</p>
    </Panel>
  );
}
