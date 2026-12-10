"use client";

import { Bot, CheckCircle2, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { ApiError, post, useApi } from "@/lib/api";
import type { InitiativeList } from "@/lib/types";
import { Button, cx, Field, FormErrors, inputClass, Loading, textareaClass } from "./ui";

export interface AssistantStatus {
  enabled: boolean;
  provider: string | null;
  model: string | null;
  tasks: { key: string; label: string; needs_initiative: boolean }[];
  disclaimer: string;
}

export interface AssistantAnswer {
  ai_generated: true;
  task_label: string;
  provider: string;
  model: string;
  content: string;
  disclaimer: string;
  figure_check: { verified: string[]; unverified: string[] };
  grounded_on: { initiative: string | null; evaluated_at: string | null; portfolio: boolean };
}

/** The AI output is always shown in this visually distinct, labelled container, as plain text. */
export function AiAnswer({ a }: { a: AssistantAnswer }) {
  return (
    <section aria-label="AI-generated suggestion" className="rounded-md border-2 border-dashed border-rule-strong bg-sunk">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-2.5">
        <span className="flex items-center gap-2 font-semibold"><Bot className="size-4" aria-hidden /> AI-generated suggestion: {a.task_label}</span>
        <span className="text-[12px] text-ink-3">{a.provider} · {a.model}</span>
      </header>
      <div className="px-4 py-3">
        {/* Plain text only: model output is never rendered as HTML. */}
        <div className="text-[13.5px] leading-relaxed whitespace-pre-wrap">{a.content}</div>
        <div className="mt-4 grid gap-2 border-t border-rule pt-3 text-[12.5px]">
          {a.figure_check.unverified.length > 0 ? (
            <p className="flex gap-2"><TriangleAlert className="mt-0.5 size-4 shrink-0" style={{ color: "var(--s-serious)" }} aria-hidden />
              <span><strong>Figures not found in AIgraveyard&apos;s results:</strong> {a.figure_check.unverified.join(", ")}. Treat them as unverified and do not rely on them.</span></p>
          ) : (
            <p className="flex gap-2 text-ink-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0" style={{ color: "var(--s-good)" }} aria-hidden />
              <span>{a.figure_check.verified.length ? `All ${a.figure_check.verified.length} figures quoted match the saved evaluation data.` : "No figures were quoted."}</span></p>
          )}
          <p className="text-ink-3">{a.disclaimer}{a.grounded_on.evaluated_at && ` Based on the evaluation saved ${new Date(a.grounded_on.evaluated_at).toLocaleString()}.`}</p>
        </div>
      </div>
    </section>
  );
}

export function AssistantDisabledNotice() {
  return (
    <div className="rounded-md border border-rule bg-panel p-4 text-[13px] text-ink-2">
      <p className="font-semibold text-ink">The AI assistant is not configured on this server.</p>
      <p className="mt-1">Everything else works without it: scoring, financial analysis, recommendations, reports and the rule-based
        assumption check on each initiative. To enable it, the server owner sets <code className="rounded bg-sunk px-1">AI_API_KEY</code> (see the deployment guide).</p>
    </div>
  );
}

export function AssistantWorkbench({ initiativeId, compact }: { initiativeId?: string; compact?: boolean }) {
  const status = useApi<AssistantStatus>("/api/assistant/status");
  const list = useApi<InitiativeList>(initiativeId ? null : "/api/initiatives?page_size=100&sort=name&order=asc");
  const [task, setTask] = useState(initiativeId ? "explain_evaluation" : "portfolio_summary");
  const [ini, setIni] = useState(initiativeId ?? "");
  const [question, setQuestion] = useState("");
  const [context, setContext] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[] | null>(null);
  const [answer, setAnswer] = useState<AssistantAnswer | null>(null);

  if (!status.data) return <Loading label="Checking assistant" />;
  if (!status.data.enabled) return <AssistantDisabledNotice />;
  const tasks = status.data.tasks.filter((t) => !initiativeId || t.needs_initiative);
  const current = status.data.tasks.find((t) => t.key === task);

  async function ask() {
    setBusy(true); setErrors(null); setAnswer(null);
    try {
      setAnswer(await post<AssistantAnswer>("/api/assistant", {
        task, initiative_id: current?.needs_initiative ? ini || null : null,
        question: question || null, business_context: task === "opportunities" ? context || null : null,
      }));
    } catch (e) { setErrors(e instanceof ApiError ? e.messages : [String(e)]); }
    finally { setBusy(false); }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className={cx("grid gap-3", !compact && "sm:grid-cols-2")}>
        <Field label="What should the assistant do?" htmlFor="ai-task">
          <select id="ai-task" className={inputClass} value={task} onChange={(e) => setTask(e.target.value)}>
            {tasks.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
        </Field>
        {!initiativeId && current?.needs_initiative && (
          <Field label="Initiative" htmlFor="ai-ini">
            <select id="ai-ini" className={inputClass} value={ini} onChange={(e) => setIni(e.target.value)}>
              <option value="">Choose an initiative</option>
              {list.data?.items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          </Field>
        )}
      </div>
      {task === "opportunities" && (
        <Field label="Describe the organisation or business area" htmlFor="ai-context" hint="For example: a regional insurer with slow claims handling and a large call centre.">
          <textarea id="ai-context" maxLength={2000} className={textareaClass} value={context} onChange={(e) => setContext(e.target.value)} />
        </Field>
      )}
      <Field label="Anything specific to focus on? (optional)" htmlFor="ai-q">
        <input id="ai-q" maxLength={1000} className={inputClass} value={question} onChange={(e) => setQuestion(e.target.value)} />
      </Field>
      <div><Button variant="primary" busy={busy} onClick={ask} disabled={current?.needs_initiative && !ini}>Generate suggestion</Button></div>
      <FormErrors messages={errors} />
      {answer && <AiAnswer a={answer} />}
    </div>
  );
}
