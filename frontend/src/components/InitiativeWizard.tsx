"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api, ApiError, patch, post, useApi } from "@/lib/api";
import type { FinancialResult, Initiative, Methodology, RiskRecord, Settings } from "@/lib/types";
import { money, pct, years } from "@/lib/format";
import { Button, cx, ErrorState, Field, FormErrors, inputClass, Loading, PageHeader, Panel, RiskBadge, Segmented,
  textareaClass, TermLabel } from "./ui";

const STEPS = [
  { title: "Problem and solution", short: "Problem" },
  { title: "Implementation and feasibility", short: "Feasibility" },
  { title: "Financial assumptions", short: "Financials" },
  { title: "Business impact and readiness", short: "Impact" },
  { title: "Risk assessment", short: "Risks" },
  { title: "Review and evaluate", short: "Review" },
];
const STEP_SCORES: Record<number, string[]> = {
  2: ["technical_feasibility", "implementation_complexity", "data_readiness"],
  4: ["business_impact", "financial_return", "customer_value", "organizational_readiness"],
  5: ["risk_and_compliance"],
};

interface Form {
  name: string; department: string; owner_name: string; status: string;
  business_problem: string; proposed_solution: string; existing_process: string; expected_benefits: string;
  technologies: string; timeline_months: string; technical_complexity: string; data_availability: string; regulatory_considerations: string;
  scores: Record<string, number | undefined>;
  fin: Record<string, string>;
  risks: RiskRecord[];
}

const EMPTY_FIN = { implementation_cost: "", monthly_operating_cost: "", annual_savings: "", annual_revenue_impact: "0",
  revenue_margin: "", adoption_rate: "100", productivity_multiplier: "1", implementation_delay_months: "0", discount_rate: "10",
  horizon_years: "5", assumption_notes: "" };

function fromInitiative(i: Initiative): Form {
  const f = i.financials;
  return {
    name: i.name, department: i.department ?? "", owner_name: i.owner_name ?? "", status: i.status,
    business_problem: i.business_problem, proposed_solution: i.proposed_solution,
    existing_process: i.existing_process ?? "", expected_benefits: i.expected_benefits ?? "",
    technologies: i.technologies.join(", "), timeline_months: i.timeline_months?.toString() ?? "",
    technical_complexity: i.technical_complexity ?? "", data_availability: i.data_availability ?? "",
    regulatory_considerations: i.regulatory_considerations ?? "",
    scores: { ...i.scores },
    fin: f ? {
      implementation_cost: String(f.implementation_cost), monthly_operating_cost: String(f.monthly_operating_cost),
      annual_savings: String(f.annual_savings), annual_revenue_impact: String(f.annual_revenue_impact),
      revenue_margin: f.revenue_margin == null ? "" : String(+(f.revenue_margin * 100).toFixed(2)),
      adoption_rate: String(+(f.adoption_rate * 100).toFixed(2)), productivity_multiplier: String(f.productivity_multiplier),
      implementation_delay_months: String(f.implementation_delay_months), discount_rate: String(+(f.discount_rate * 100).toFixed(2)),
      horizon_years: String(f.horizon_years), assumption_notes: f.assumption_notes ?? "",
    } : { ...EMPTY_FIN },
    risks: i.risks.map((r) => ({ category: r.category, probability: r.probability, impact: r.impact, status: r.status, mitigation_plan: r.mitigation_plan ?? "" })),
  };
}

const blank: Form = { name: "", department: "", owner_name: "", status: "Draft", business_problem: "", proposed_solution: "",
  existing_process: "", expected_benefits: "", technologies: "", timeline_months: "", technical_complexity: "", data_availability: "",
  regulatory_considerations: "", scores: {}, fin: { ...EMPTY_FIN }, risks: [] };

// ---- Client-side validation (mirrors the API; the API remains the authority) ----------------

type Errors = Record<string, string>;

function finPayload(fin: Record<string, string>) {
  const n = (k: string) => (fin[k] === "" || fin[k] === undefined ? NaN : Number(fin[k]));
  return {
    implementation_cost: n("implementation_cost"), monthly_operating_cost: n("monthly_operating_cost"),
    annual_savings: n("annual_savings"), annual_revenue_impact: fin.annual_revenue_impact === "" ? 0 : n("annual_revenue_impact"),
    revenue_margin: fin.revenue_margin === "" ? null : n("revenue_margin") / 100,
    adoption_rate: n("adoption_rate") / 100, productivity_multiplier: n("productivity_multiplier"),
    implementation_delay_months: n("implementation_delay_months"), discount_rate: n("discount_rate") / 100,
    horizon_years: n("horizon_years"), assumption_notes: fin.assumption_notes || null,
  };
}

function validate(step: number, f: Form): Errors {
  const e: Errors = {};
  if (step === 1) {
    if (f.name.trim().length < 2) e.name = "Enter a name of at least 2 characters.";
    if (f.business_problem.trim().length < 10) e.business_problem = "Describe the problem in at least 10 characters.";
    if (f.proposed_solution.trim().length < 10) e.proposed_solution = "Describe the solution in at least 10 characters.";
  }
  if (step === 2 && f.timeline_months && !(Number(f.timeline_months) >= 1 && Number(f.timeline_months) <= 120))
    e.timeline_months = "Enter 1 to 120 months.";
  if (step === 3) {
    const p = finPayload(f.fin);
    const need = (k: keyof typeof p, msg: string, ok: (v: number) => boolean) => {
      const v = p[k] as number;
      if (Number.isNaN(v) || !ok(v)) e[k] = msg;
    };
    need("implementation_cost", "Enter a cost of 0 or more.", (v) => v >= 0);
    need("monthly_operating_cost", "Enter a cost of 0 or more.", (v) => v >= 0);
    need("annual_savings", "Enter a number (use 0 if none; negative is allowed).", () => true);
    need("annual_revenue_impact", "Enter a number (0 if none).", () => true);
    if (p.revenue_margin !== null && (Number.isNaN(p.revenue_margin) || p.revenue_margin < 0 || p.revenue_margin > 1)) e.revenue_margin = "Enter 0 to 100%.";
    need("adoption_rate", "Enter 0 to 100%.", (v) => v >= 0 && v <= 1);
    need("productivity_multiplier", "Enter 0 to 3.", (v) => v >= 0 && v <= 3);
    need("implementation_delay_months", "Enter 0 to 120 whole months.", (v) => Number.isInteger(v) && v >= 0 && v <= 120);
    need("discount_rate", "Enter at least 0% and below 100%.", (v) => v >= 0 && v < 1);
    need("horizon_years", "Enter 1 to 10 years.", (v) => Number.isInteger(v) && v >= 1 && v <= 10);
  }
  return e;
}

function stepPayload(step: number, f: Form) {
  const scores = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, f.scores[k] ?? null]));
  switch (step) {
    case 1: return { name: f.name, department: f.department || null, owner_name: f.owner_name || null, status: f.status,
      business_problem: f.business_problem, proposed_solution: f.proposed_solution,
      existing_process: f.existing_process || null, expected_benefits: f.expected_benefits || null };
    case 2: return { technologies: f.technologies.split(",").map((t) => t.trim()).filter(Boolean),
      timeline_months: f.timeline_months ? Number(f.timeline_months) : null, technical_complexity: f.technical_complexity || null,
      data_availability: f.data_availability || null, regulatory_considerations: f.regulatory_considerations || null,
      scores: scores(STEP_SCORES[2]) };
    case 3: return { financials: finPayload(f.fin) };
    case 4: return { scores: scores(STEP_SCORES[4]) };
    case 5: return { scores: scores(STEP_SCORES[5]), risks: f.risks.map((r) => ({ ...r, mitigation_plan: r.mitigation_plan || null })) };
    default: return {};
  }
}

// ---- Wizard ------------------------------------------------------------------------------------

export function InitiativeWizard({ initiativeId, initialStep = 1 }: { initiativeId?: string; initialStep?: number }) {
  const router = useRouter();
  const [id, setId] = useState(initiativeId);
  const [step, setStep] = useState(initialStep);
  const [form, setForm] = useState<Form>(blank);
  const [loaded, setLoaded] = useState(!initiativeId);
  const [loadError, setLoadError] = useState<string[] | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [serverErrors, setServerErrors] = useState<string[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [initiative, setInitiative] = useState<Initiative | null>(null);
  const settings = useApi<Settings>("/api/settings");
  const methodology = useApi<Methodology>("/api/methodology");

  useEffect(() => {
    if (!initiativeId) return;
    api<Initiative>(`/api/initiatives/${initiativeId}`)
      .then((i) => { setForm(fromInitiative(i)); setInitiative(i); setLoaded(true); })
      .catch((e) => setLoadError(e instanceof ApiError ? e.messages : [String(e)]));
  }, [initiativeId]);

  // Keep the current step in the URL so a reload (or a shared link) resumes at the same step.
  useEffect(() => {
    if (id) window.history.replaceState(null, "", `/initiatives/${id}/edit?step=${step}`);
  }, [id, step]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setFin = (k: string, v: string) => setForm((f) => ({ ...f, fin: { ...f.fin, [k]: v } }));
  const setScore = (k: string, v: number | undefined) => setForm((f) => ({ ...f, scores: { ...f.scores, [k]: v } }));

  async function save(nextStep?: number, exit = false) {
    const errs = validate(step, form);
    setErrors(errs);
    setServerErrors(null);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      let saved: Initiative;
      if (!id) {
        saved = await post<Initiative>("/api/initiatives", stepPayload(1, form));
        setId(saved.id);
        router.replace(`/initiatives/${saved.id}/edit?step=${nextStep ?? step}`);
      } else if (step < 6) {
        saved = await patch<Initiative>(`/api/initiatives/${id}`, stepPayload(step, form));
      } else {
        saved = await api<Initiative>(`/api/initiatives/${id}`);
      }
      setInitiative(saved);
      setSavedAt(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
      if (exit) router.push(`/initiatives/${saved.id}`);
      else if (nextStep) { setStep(nextStep); window.scrollTo({ top: 0 }); }
    } catch (e) {
      setServerErrors(e instanceof ApiError ? e.messages : [String(e)]);
    } finally {
      setSaving(false);
    }
  }

  async function evaluate() {
    if (!id) return;
    setSaving(true); setServerErrors(null);
    try {
      await post(`/api/initiatives/${id}/evaluate`);
      router.push(`/initiatives/${id}`);
    } catch (e) {
      setServerErrors(e instanceof ApiError ? e.messages : [String(e)]);
      setSaving(false);
    }
  }

  if (loadError) return <ErrorState messages={loadError} />;
  if (!loaded || !settings.data) return <Loading label="Loading initiative" />;
  const criteria = Object.fromEntries(settings.data.criteria.map((c) => [c.key, c]));

  return (
    <>
      <PageHeader title={id ? `Edit: ${form.name || "initiative"}` : "New AI initiative"}
        description={id ? "Changes are saved step by step. Re-evaluate when you are done; past evaluations stay in history." :
          "Six short steps. Your draft is saved from step 1 onward, so you can stop and come back."} />

      <ol className="mb-6 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-rule bg-rule text-[12.5px] sm:grid-cols-6" aria-label="Steps">
        {STEPS.map((s, i) => {
          const n = i + 1;
          const reachable = Boolean(id) || n === 1;
          return (
            <li key={s.title} className="bg-panel">
              <button disabled={!reachable} onClick={() => reachable && setStep(n)} aria-current={step === n ? "step" : undefined}
                className={cx("flex h-full w-full items-center gap-2 px-3 py-2.5 text-left disabled:cursor-not-allowed",
                  step === n ? "bg-accent-soft font-semibold text-ink" : "text-ink-2 hover:text-ink")}>
                <span className={cx("grid size-5 shrink-0 place-items-center rounded-full border text-[11px]",
                  step === n ? "border-accent bg-accent text-accent-ink" : n < step ? "border-accent text-accent" : "border-rule-strong")}>
                  {n < step ? <Check className="size-3" /> : n}
                </span>
                <span><span className="hidden sm:inline">{s.short}</span><span className="sm:hidden">{n === step ? s.short : ""}</span></span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex flex-col gap-5">
          <h2 className="font-display text-[22px] font-medium">{STEPS[step - 1].title}</h2>
          <FormErrors messages={serverErrors} />

          {step === 1 && <StepProblem form={form} set={set} errors={errors} />}
          {step === 2 && <>
            <StepFeasibility form={form} set={set} errors={errors} />
            <ScoreGroup keys={STEP_SCORES[2]} criteria={criteria} scores={form.scores} setScore={setScore} />
          </>}
          {step === 3 && <StepFinancials fin={form.fin} setFin={setFin} errors={errors} />}
          {step === 4 && <ScoreGroup keys={STEP_SCORES[4]} criteria={criteria} scores={form.scores} setScore={setScore} />}
          {step === 5 && <>
            <ScoreGroup keys={STEP_SCORES[5]} criteria={criteria} scores={form.scores} setScore={setScore} />
            <RiskEditor risks={form.risks} onChange={(r) => set("risks", r)} categories={methodology.data?.risk_categories ?? []} />
          </>}
          {step === 6 && <StepReview form={form} initiative={initiative} criteria={criteria} goTo={setStep} />}

          <div className="flex flex-wrap items-center gap-2 border-t border-rule pt-4">
            {step > 1 && <Button onClick={() => save(step - 1)} disabled={saving}>Back</Button>}
            {step < 6 && <Button variant="primary" busy={saving} onClick={() => save(step + 1)}>Save and continue</Button>}
            {step === 6 && (
              <Button variant="primary" busy={saving} onClick={evaluate} disabled={!initiative?.completeness.ready_to_evaluate}>
                Evaluate initiative
              </Button>
            )}
            {id && step < 6 && <Button variant="ghost" onClick={() => save(undefined, true)} disabled={saving}>Save draft and exit</Button>}
            <span className="ml-auto text-[12px] text-ink-3" aria-live="polite">{savedAt && `Draft saved at ${savedAt}`}</span>
          </div>
        </div>

        <aside aria-label="Step help" className="lg:sticky lg:top-6 lg:self-start">
          <Panel title="How this step is used">
            <StepHelp step={step} />
          </Panel>
        </aside>
      </div>
    </>
  );
}

// ---- Steps -------------------------------------------------------------------------------------

type SetFn = <K extends keyof Form>(k: K, v: Form[K]) => void;

function StepProblem({ form, set, errors }: { form: Form; set: SetFn; errors: Errors }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><Field label="Initiative name" htmlFor="name" error={errors.name}>
        <input id="name" className={inputClass} value={form.name} aria-invalid={!!errors.name} maxLength={120}
          onChange={(e) => set("name", e.target.value)} placeholder="For example: Automated claims triage" /></Field></div>
      <Field label="Department" htmlFor="department" hint="The team that sponsors and benefits from it.">
        <input id="department" className={inputClass} value={form.department} maxLength={80} onChange={(e) => set("department", e.target.value)} /></Field>
      <Field label="Project owner" htmlFor="owner" hint="A name or role. No contact details needed.">
        <input id="owner" className={inputClass} value={form.owner_name} maxLength={120} onChange={(e) => set("owner_name", e.target.value)} /></Field>
      <div className="sm:col-span-2"><Field label="Business problem" htmlFor="problem" error={errors.business_problem}
        hint="What is going wrong today, for whom, and how often?">
        <textarea id="problem" className={textareaClass} value={form.business_problem} aria-invalid={!!errors.business_problem}
          onChange={(e) => set("business_problem", e.target.value)} /></Field></div>
      <div className="sm:col-span-2"><Field label="Proposed AI solution" htmlFor="solution" error={errors.proposed_solution}
        hint="What the AI does, and where people stay in the loop.">
        <textarea id="solution" className={textareaClass} value={form.proposed_solution} aria-invalid={!!errors.proposed_solution}
          onChange={(e) => set("proposed_solution", e.target.value)} /></Field></div>
      <Field label="Existing process" htmlFor="existing"><textarea id="existing" className={textareaClass} value={form.existing_process}
        onChange={(e) => set("existing_process", e.target.value)} /></Field>
      <Field label="Expected business benefits" htmlFor="benefits" hint="In words; the figures come in step 3.">
        <textarea id="benefits" className={textareaClass} value={form.expected_benefits} onChange={(e) => set("expected_benefits", e.target.value)} /></Field>
      <Field label="Evaluation status" htmlFor="status">
        <select id="status" className={inputClass} value={form.status} onChange={(e) => set("status", e.target.value)}>
          {["Draft", "Under review", "Approved", "Rejected", "On hold"].map((s) => <option key={s}>{s}</option>)}
        </select></Field>
    </div>
  );
}

function StepFeasibility({ form, set, errors }: { form: Form; set: SetFn; errors: Errors }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><Field label="Required technologies" htmlFor="tech" hint="Separate with commas, for example: LLM API, vector database, ERP integration.">
        <input id="tech" className={inputClass} value={form.technologies} onChange={(e) => set("technologies", e.target.value)} /></Field></div>
      <Field label="Implementation timeline (months)" htmlFor="timeline" error={errors.timeline_months}>
        <input id="timeline" type="number" min={1} max={120} className={inputClass} value={form.timeline_months} aria-invalid={!!errors.timeline_months}
          onChange={(e) => set("timeline_months", e.target.value)} /></Field>
      <Field label="Technical complexity" htmlFor="complexity" hint="A quick label; the scored rating is below.">
        <select id="complexity" className={inputClass} value={form.technical_complexity} onChange={(e) => set("technical_complexity", e.target.value)}>
          <option value="">Not set</option>{["Low", "Medium", "High"].map((c) => <option key={c}>{c}</option>)}
        </select></Field>
      <Field label="Data availability" htmlFor="data"><textarea id="data" className={textareaClass} value={form.data_availability}
        onChange={(e) => set("data_availability", e.target.value)} placeholder="What data exists, how clean it is, who owns it" /></Field>
      <Field label="Regulatory and privacy considerations" htmlFor="reg"><textarea id="reg" className={textareaClass} value={form.regulatory_considerations}
        onChange={(e) => set("regulatory_considerations", e.target.value)} /></Field>
    </div>
  );
}

function NumField({ k, label, fin, setFin, errors, suffix, prefix, hint, term, step = "any" }: {
  k: string; label: string; fin: Record<string, string>; setFin: (k: string, v: string) => void; errors: Errors;
  suffix?: string; prefix?: string; hint?: string; term?: Parameters<typeof Field>[0]["term"]; step?: string;
}) {
  return (
    <Field label={label} htmlFor={k} error={errors[k]} hint={hint} term={term}>
      <div className="relative">
        {prefix && <span className="pointer-events-none absolute top-2 left-2.5 text-ink-3">{prefix}</span>}
        <input id={k} type="number" step={step} inputMode="decimal" className={cx(inputClass, prefix && "pl-6", suffix && "pr-14")}
          value={fin[k]} aria-invalid={!!errors[k]} onChange={(e) => setFin(k, e.target.value)} />
        {suffix && <span className="pointer-events-none absolute top-2 right-2.5 text-ink-3">{suffix}</span>}
      </div>
    </Field>
  );
}

function StepFinancials({ fin, setFin, errors }: { fin: Record<string, string>; setFin: (k: string, v: string) => void; errors: Errors }) {
  const p = finPayload(fin);
  const valid = Object.keys(validate(3, { ...blank, fin })).length === 0;
  const [preview, setPreview] = useState<FinancialResult | null>(null);
  const key = JSON.stringify(p);
  useEffect(() => {
    if (!valid) { setPreview(null); return; }
    const t = setTimeout(() => {
      post<FinancialResult>("/api/financials", p).then(setPreview).catch(() => setPreview(null));
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, valid]);
  const revenueWithoutMargin = Number(fin.annual_revenue_impact || 0) !== 0 && fin.revenue_margin === "";

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <NumField k="implementation_cost" label="Implementation cost" prefix="$" fin={fin} setFin={setFin} errors={errors} hint="One-time, paid at the start." />
        <NumField k="monthly_operating_cost" label="Monthly operating cost" prefix="$" fin={fin} setFin={setFin} errors={errors} term="opex" />
        <NumField k="annual_savings" label="Annual cost savings" prefix="$" fin={fin} setFin={setFin} errors={errors} hint="At full adoption. Negative if costs rise." />
        <NumField k="annual_revenue_impact" label="Annual revenue impact" prefix="$" fin={fin} setFin={setFin} errors={errors} hint="Incremental revenue at full adoption. 0 if none." />
        <NumField k="revenue_margin" label="Contribution margin on revenue" suffix="%" fin={fin} setFin={setFin} errors={errors} term="margin"
          hint={Number(fin.annual_revenue_impact || 0) !== 0 ? "Required because a revenue impact is entered." : "Only needed when there is a revenue impact."} />
        <NumField k="adoption_rate" label="Adoption rate" suffix="%" fin={fin} setFin={setFin} errors={errors} term="adoption" />
        <NumField k="implementation_delay_months" label="Months until go-live" fin={fin} setFin={setFin} errors={errors} term="delay" step="1" />
        <NumField k="productivity_multiplier" label="Productivity multiplier" fin={fin} setFin={setFin} errors={errors} term="productivity" />
        <NumField k="discount_rate" label="Discount rate" suffix="%" fin={fin} setFin={setFin} errors={errors} term="discountRate" />
        <Field label="Analysis horizon" htmlFor="horizon" term="horizon" error={errors.horizon_years}>
          <select id="horizon" className={inputClass} value={fin.horizon_years} onChange={(e) => setFin("horizon_years", e.target.value)}>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((y) => <option key={y} value={y}>{y} year{y > 1 ? "s" : ""}</option>)}
          </select>
        </Field>
        <div className="sm:col-span-2"><Field label="Notes on these assumptions" htmlFor="notes" hint="Where the numbers came from. Shown in reports.">
          <textarea id="notes" className={textareaClass} value={fin.assumption_notes} onChange={(e) => setFin("assumption_notes", e.target.value)} /></Field></div>
      </div>

      {revenueWithoutMargin && (
        <p role="note" className="rounded-md border border-rule-strong bg-panel p-3 text-[13px]">
          <span className="font-semibold">Revenue is not profit.</span> Without a contribution margin, the revenue impact is left out of
          every figure and the evaluation is marked incomplete. Its recommendation is capped at Reassess until a margin is added.
        </p>
      )}

      <Panel title="Live preview" aside="Calculated by the backend; not saved until you continue">
        {!valid ? <p className="text-ink-3">Complete the required fields to see ROI, NPV and payback.</p> : !preview ? <p className="text-ink-3">Calculating…</p> : (
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div><dt className="text-[12px] text-ink-2"><TermLabel k="npv">NPV</TermLabel></dt><dd className={cx("text-[18px] font-semibold", preview.npv < 0 && "text-neg")}>{money(preview.npv)}</dd></div>
            <div><dt className="text-[12px] text-ink-2"><TermLabel k="roi">ROI</TermLabel></dt><dd className="text-[18px] font-semibold">{pct(preview.roi)}</dd></div>
            <div><dt className="text-[12px] text-ink-2"><TermLabel k="irr">IRR</TermLabel></dt><dd className="text-[18px] font-semibold">{pct(preview.irr, 1)}</dd></div>
            <div><dt className="text-[12px] text-ink-2"><TermLabel k="payback">Payback</TermLabel></dt><dd className="text-[18px] font-semibold">{years(preview.payback_years)}</dd></div>
            {preview.notes.length > 0 && <ul className="col-span-full list-disc pl-5 text-[12.5px] text-ink-2">{preview.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
          </dl>
        )}
      </Panel>
    </>
  );
}

function ScoreGroup({ keys, criteria, scores, setScore }: {
  keys: string[]; criteria: Record<string, Settings["criteria"][number]>; scores: Record<string, number | undefined>; setScore: (k: string, v: number | undefined) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      {keys.map((k) => {
        const c = criteria[k];
        const v = scores[k];
        return (
          <fieldset key={k} className="rounded-md border border-rule bg-panel p-4">
            <legend className="sr-only">{c.name}</legend>
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">{c.name}</span>
              <span className="text-[12px] text-ink-3">Weight {c.weight}%{c.direction === "lower_is_better" && ", lower is better"}</span>
            </div>
            <p className="mb-3 text-[12.5px] text-ink-2">{c.rating_guide}</p>
            <div role="radiogroup" aria-label={`${c.name} rating`} className="flex flex-wrap gap-1">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button" role="radio" aria-checked={v === n} onClick={() => setScore(k, n)}
                  className={cx("h-8 w-9 rounded-[6px] border text-[13px]",
                    v === n ? "border-accent bg-accent font-semibold text-accent-ink" : "border-rule-strong bg-panel text-ink-2 hover:border-ink-3")}>
                  {n}
                </button>
              ))}
              {v !== undefined && <Button variant="ghost" onClick={() => setScore(k, undefined)}>Clear</Button>}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

function RiskEditor({ risks, onChange, categories }: { risks: RiskRecord[]; onChange: (r: RiskRecord[]) => void; categories: Methodology["risk_categories"] }) {
  const unused = categories.filter((c) => !risks.some((r) => r.category === c.key));
  const update = (i: number, patchObj: Partial<RiskRecord>) => onChange(risks.map((r, j) => (j === i ? { ...r, ...patchObj } : r)));
  const level = (s: number) => (s >= 15 ? "Critical" : s >= 10 ? "High" : s >= 5 ? "Medium" : "Low") as "Critical" | "High" | "Medium" | "Low";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold">Risk register</h3>
        <span className="text-[12px] text-ink-3"><TermLabel k="severity">Severity</TermLabel> = probability × impact</span>
      </div>
      {risks.length === 0 && <p className="text-ink-2">No risks recorded yet. Add the ones that apply; an unresolved critical risk caps the recommendation at Reassess.</p>}
      {risks.map((r, i) => {
        const cat = categories.find((c) => c.key === r.category);
        const sev = r.probability * r.impact;
        return (
          <div key={r.category} className="rounded-md border border-rule bg-panel p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{cat?.name ?? r.category}</span>
              <span className="flex items-center gap-3 text-[12.5px]"><span>Severity {sev}</span><RiskBadge level={level(sev)} />
                <Button variant="ghost" aria-label={`Remove ${cat?.name}`} onClick={() => onChange(risks.filter((_, j) => j !== i))}><Trash2 className="size-3.5" /></Button></span>
            </div>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              <Field label="Probability (1–5)" htmlFor={`p-${r.category}`}>
                <select id={`p-${r.category}`} className={inputClass} value={r.probability} onChange={(e) => update(i, { probability: Number(e.target.value) })}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></Field>
              <Field label="Impact (1–5)" htmlFor={`i-${r.category}`}>
                <select id={`i-${r.category}`} className={inputClass} value={r.impact} onChange={(e) => update(i, { impact: Number(e.target.value) })}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></Field>
              <Field label="Status" htmlFor={`s-${r.category}`}>
                <select id={`s-${r.category}`} className={inputClass} value={r.status} onChange={(e) => update(i, { status: e.target.value as RiskRecord["status"] })}>
                  <option value="open">Open</option><option value="mitigating">Mitigating</option><option value="resolved">Resolved</option></select></Field>
              <div className="sm:col-span-3"><Field label="Mitigation plan" htmlFor={`m-${r.category}`} hint={cat ? `Suggested: ${cat.mitigation}` : undefined}>
                <input id={`m-${r.category}`} className={inputClass} value={r.mitigation_plan ?? ""} onChange={(e) => update(i, { mitigation_plan: e.target.value })} /></Field></div>
            </div>
          </div>
        );
      })}
      {unused.length > 0 && (
        <div className="flex items-center gap-2">
          <select aria-label="Risk category to add" id="add-risk" className={cx(inputClass, "w-auto!")} defaultValue="">
            <option value="" disabled>Choose a risk category</option>
            {unused.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
          </select>
          <Button onClick={() => {
            const el = document.getElementById("add-risk") as HTMLSelectElement;
            if (el.value) { onChange([...risks, { category: el.value, probability: 3, impact: 3, status: "open", mitigation_plan: "" }]); el.value = ""; }
          }}><Plus className="size-4" /> Add risk</Button>
        </div>
      )}
    </div>
  );
}

function StepReview({ form, initiative, criteria, goTo }: { form: Form; initiative: Initiative | null; criteria: Record<string, Settings["criteria"][number]>; goTo: (n: number) => void }) {
  const p = useMemo(() => finPayload(form.fin), [form.fin]);
  const c = initiative?.completeness;
  const row = (label: string, value: React.ReactNode) => (
    <div className="grid grid-cols-[180px_1fr] gap-3 border-t border-rule py-2 first:border-0"><dt className="text-ink-2">{label}</dt><dd>{value || <span className="text-ink-3">Not provided</span>}</dd></div>
  );
  return (
    <div className="flex flex-col gap-4">
      {c && !c.ready_to_evaluate && (
        <div role="alert" className="rounded-md border border-rule-strong bg-panel p-3">
          <p className="font-semibold">Not ready to evaluate yet</p>
          <ul className="mt-1 list-disc pl-5 text-ink-2">{c.missing.map((m) => <li key={m}>{m}</li>)}</ul>
        </div>
      )}
      {c?.ready_to_evaluate && c.missing.length > 0 && <p className="text-[13px] text-ink-2">{c.missing.join(" ")}</p>}
      <Panel title="Problem and solution" aside={<button className="text-accent underline" onClick={() => goTo(1)}>Edit</button>}>
        <dl className="text-[13px]">{row("Name", form.name)}{row("Department", form.department)}{row("Problem", form.business_problem)}{row("Solution", form.proposed_solution)}</dl>
      </Panel>
      <Panel title="Financial assumptions" aside={<button className="text-accent underline" onClick={() => goTo(3)}>Edit</button>}>
        <dl className="text-[13px]">
          {row("Implementation cost", money(p.implementation_cost))}{row("Operating cost", `${money(p.monthly_operating_cost)} a month`)}
          {row("Annual savings", money(p.annual_savings))}{row("Revenue impact", money(p.annual_revenue_impact))}
          {row("Contribution margin", p.revenue_margin === null ? null : pct(p.revenue_margin))}
          {row("Adoption, go-live", `${pct(p.adoption_rate)} adoption, live after ${p.implementation_delay_months} months`)}
          {row("Discount rate, horizon", `${pct(p.discount_rate, 1)} over ${p.horizon_years} years`)}
        </dl>
      </Panel>
      <Panel title="Scorecard" aside={<span><button className="text-accent underline" onClick={() => goTo(4)}>Edit</button></span>}>
        <dl className="grid gap-x-6 text-[13px] sm:grid-cols-2">
          {Object.values(criteria).map((cr) => row(cr.name, form.scores[cr.key] !== undefined ? `${form.scores[cr.key]}/10` : null))}
        </dl>
      </Panel>
      <Panel title={`Risks (${form.risks.length})`} aside={<button className="text-accent underline" onClick={() => goTo(5)}>Edit</button>}>
        {form.risks.length === 0 ? <p className="text-ink-2">None recorded.</p> : (
          <ul className="text-[13px]">{form.risks.map((r) => <li key={r.category} className="flex justify-between border-t border-rule py-1.5 first:border-0">
            <span>{r.category.replaceAll("_", " ")}</span><span className="text-ink-2">P{r.probability} × I{r.impact} = {r.probability * r.impact}, {r.status}</span></li>)}</ul>
        )}
      </Panel>
      {initiative && <p className="text-[12.5px] text-ink-3">After evaluating you can review the result, run scenarios and compare it with other initiatives. <Link className="underline" href={`/initiatives/${initiative.id}`}>Open the initiative without evaluating</Link>.</p>}
    </div>
  );
}

function StepHelp({ step }: { step: number }) {
  const text: Record<number, React.ReactNode> = {
    1: <>Name and describe the opportunity in plain language. Executives read this first on the evaluation page. Only the name, problem and solution are required to save a draft.</>,
    2: <>Ratings here feed three scorecard criteria. <strong>Implementation complexity</strong> is rated the natural way (10 = very complex) and flipped automatically, so a higher score always means more favourable.</>,
    3: <>These numbers drive ROI, NPV, IRR, payback and break-even. All calculations run on the server with the same tested engine used for every evaluation. Undefined results show as n/a, never as zero.</>,
    4: <>Business impact carries the largest default weight (25%). Rate against the guide under each criterion, not against other initiatives.</>,
    5: <>Each risk gets a severity from 1 to 25. An <strong>unresolved critical</strong> risk (15 or more) caps the recommendation at Reassess, however good the numbers look.</>,
    6: <>Evaluating saves an immutable snapshot of every input, so later edits never rewrite this result.</>,
  };
  return <p className="text-[13px] text-ink-2">{text[step]}</p>;
}
