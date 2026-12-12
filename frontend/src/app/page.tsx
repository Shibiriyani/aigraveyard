"use client";

import Link from "next/link";
import { TransitionLink } from "@/components/TransitionLink";
import { Reveal } from "@/components/landing/Reveal";
import { SectionBoundary } from "@/components/landing/SectionBoundary";
import { ArrowRight, Calculator, ClipboardCheck, Code2, FileText, Scale, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import { BrandMark } from "@/components/AppShell";
import { SurvivalCurve } from "@/components/landing/SurvivalCurve";
import { QuickEstimate } from "@/components/landing/QuickEstimate";
import { RotatingHeadline } from "@/components/landing/RotatingHeadline";
import { BreakEvenRace } from "@/components/landing/BreakEvenRace";
import { VerdictLab } from "@/components/landing/VerdictLab";
import dynamic from "next/dynamic";

// The 3D hero loads after the page (no server render; three.js stays out of the first paint).
const GraveyardScene = dynamic(() => import("@/components/landing/GraveyardScene"), { ssr: false });

const CASE_STUDY = "https://shibiriyani.github.io/aigraveyard/";
const SOURCE = "https://github.com/Shibiriyani/aigraveyard";


const STEPS = [
  { Icon: ClipboardCheck, title: "Score", body: "Rate eight criteria, from business impact to data readiness and compliance exposure, against weights you control." },
  { Icon: Calculator, title: "Model", body: "ROI, NPV, IRR, payback and break-even over three or five years, from the costs and benefits you enter." },
  { Icon: Scale, title: "Decide", body: "A verdict with its reasons. Guardrails stop a negative NPV from reading as Pursue, and an unresolved critical risk caps it at Reassess." },
];

const TRUST = [
  { Icon: Calculator, title: "Every number explained", body: "Each formula is shown filled in with the initiative's own figures." },
  { Icon: ShieldCheck, title: "A tested engine", body: "Scores and financials come from deterministic Python with published formulas, checked on every push." },
  { Icon: Sparkles, title: "AI that can't invent figures", body: "The optional assistant explains results; any number it quotes that the engine didn't produce is flagged." },
  { Icon: UserRound, title: "Your own private demo", body: "Each visitor gets a separate workspace of sample data, with a reset button. No sign-up." },
];

export default function Landing() {
  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark className="size-8 text-ink" />
          <span className="font-display text-[19px] font-semibold tracking-[-0.02em]" style={{ viewTransitionName: "brand-word" }}><span className="text-accent">AI</span>graveyard</span>
        </Link>
        <nav aria-label="Site" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px]">
          <a href={CASE_STUDY} className="text-ink-2 hover:text-ink">Case study</a>
          <a href={SOURCE} className="text-ink-2 hover:text-ink">Source code</a>
          <TransitionLink href="/overview" className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-accent px-4 font-medium text-accent-ink hover:opacity-90">
            Try the demo <ArrowRight className="size-4" aria-hidden />
          </TransitionLink>
        </nav>
      </header>

      <main id="main">
        <section aria-labelledby="hero-title" className="relative overflow-hidden">
          <SectionBoundary label="3D scene" silent><GraveyardScene className="absolute inset-x-0 bottom-0 h-[360px] lg:inset-y-0 lg:h-auto" /></SectionBoundary>
          <div className="pointer-events-none relative mx-auto flex max-w-[1200px] flex-col px-5 pt-10 pb-[380px] sm:px-8 lg:min-h-[640px] lg:justify-center lg:pt-16 lg:pb-24">
            <div className="pointer-events-auto relative z-10 flex max-w-[560px] flex-col gap-6">
              <RotatingHeadline />
              <p className="max-w-[540px] text-[18px] leading-relaxed text-ink-2">
                AIgraveyard scores proposed AI initiatives on value, feasibility and risk, models their returns, and gives an
                explainable verdict: pursue, pilot first, reassess or do not pursue.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <TransitionLink href="/overview" className="inline-flex h-12 items-center gap-2 rounded-[12px] bg-accent px-5 text-[15px] font-medium text-accent-ink hover:opacity-90">
                  Try the demo <ArrowRight className="size-4" aria-hidden />
                </TransitionLink>
                <a href={CASE_STUDY} className="inline-flex h-12 items-center gap-2 rounded-[12px] border border-rule-strong px-5 text-[15px] font-medium hover:bg-panel">
                  <FileText className="size-4" aria-hidden /> Read the case study
                </a>
              </div>
              <p className="text-[13px] text-ink-3">No sign-up. The demo company and its initiatives are fictional.</p>
            </div>
          </div>
        </section>

        <section aria-label="Survival curve of the sample portfolio" className="mx-auto max-w-[1200px] px-5 pt-12 pb-20 sm:px-8">
          <Reveal><div className="mx-auto max-w-[860px]"><SectionBoundary label="survival curve"><SurvivalCurve /></SectionBoundary></div></Reveal>
        </section>

        <section aria-labelledby="race-title" className="mx-auto flex max-w-[1200px] flex-col gap-8 px-5 pb-20 sm:px-8">
          <Reveal><div className="flex max-w-[680px] flex-col gap-3">
            <h2 id="race-title" className="font-display text-[32px] leading-tight font-semibold tracking-[-0.03em] sm:text-[38px]">
              Watch them race to break-even
            </h2>
            <p className="text-[16px] leading-relaxed text-ink-2">
              Every bet starts underwater. The engine tracks when each one climbs back above zero, and which never do.
              Hover a line to follow it.
            </p>
          </div></Reveal>
          <Reveal delay={120}><SectionBoundary label="break-even chart"><BreakEvenRace /></SectionBoundary></Reveal>
        </section>

        <section aria-labelledby="lab-title" className="border-y border-rule bg-sunk">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-5 py-20 sm:px-8">
            <Reveal><div className="flex max-w-[680px] flex-col gap-3">
              <h2 id="lab-title" className="font-display text-[32px] leading-tight font-semibold tracking-[-0.03em] sm:text-[38px]">
                What would change the verdict?
              </h2>
              <p className="text-[16px] leading-relaxed text-ink-2">
                Resolve a risk, cut the cost or change adoption, and the engine re-runs the evaluation as you go. Try resolving
                the compliance risk on fraud detection.
              </p>
            </div></Reveal>
            <Reveal delay={120}><SectionBoundary label="verdict lab"><VerdictLab /></SectionBoundary></Reveal>
          </div>
        </section>

        <section aria-labelledby="estimate-title" className="mx-auto flex max-w-[1200px] flex-col gap-8 px-5 py-20 sm:px-8">
          <Reveal><div className="flex max-w-[640px] flex-col gap-3">
            <h2 id="estimate-title" className="font-display text-[32px] leading-tight font-semibold tracking-[-0.03em] sm:text-[38px]">
              Test a bet of your own
            </h2>
            <p className="text-[16px] leading-relaxed text-ink-2">Move the sliders and the engine recalculates the returns as you go.</p>
          </div></Reveal>
          <Reveal delay={120}><SectionBoundary label="estimator"><QuickEstimate /></SectionBoundary></Reveal>
        </section>

        <section aria-labelledby="how-title" className="border-y border-rule bg-panel">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-10 px-5 py-16 sm:px-8">
            <Reveal><h2 id="how-title" className="max-w-[640px] font-display text-[32px] leading-tight font-semibold tracking-[-0.03em] sm:text-[38px]">
              From proposal to verdict in three steps
            </h2></Reveal>
            <ol className="grid gap-8 md:grid-cols-3">
              {STEPS.map(({ Icon, title, body }, i) => (
                <li key={title}><Reveal delay={i * 140} className="flex flex-col gap-3">
                  <span className="flex items-center gap-3">
                    <span className="flex size-10 items-center justify-center rounded-[12px] bg-accent-soft text-accent"><Icon className="size-5" aria-hidden /></span>
                    <span className="text-[13px] font-medium text-ink-3">Step {i + 1}</span>
                  </span>
                  <h3 className="font-display text-[22px] font-semibold tracking-[-0.02em]">{title}</h3>
                  <p className="text-[15px] leading-relaxed text-ink-2">{body}</p>
                </Reveal></li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="trust-title" className="mx-auto flex max-w-[1200px] flex-col gap-10 px-5 py-16 sm:px-8">
          <Reveal><h2 id="trust-title" className="max-w-[640px] font-display text-[32px] leading-tight font-semibold tracking-[-0.03em] sm:text-[38px]">
            Built to be checked, not just believed
          </h2></Reveal>
          <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {TRUST.map(({ Icon, title, body }, i) => (
              <Reveal key={title} delay={i * 110} className="flex gap-4">
                <Icon className="mt-1 size-5 shrink-0 text-accent" aria-hidden />
                <div className="flex flex-col gap-1.5">
                  <h3 className="text-[17px] font-semibold">{title}</h3>
                  <p className="text-[15px] leading-relaxed text-ink-2">{body}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal><div className="flex flex-col items-start gap-5 rounded-[20px] bg-accent-soft p-7 sm:flex-row sm:items-center sm:justify-between sm:p-9">
            <p className="max-w-[560px] font-display text-[24px] leading-snug font-semibold tracking-[-0.02em]">
              Explore the sample portfolio, or add an initiative of your own and watch the verdict change.
            </p>
            <TransitionLink href="/overview" className="inline-flex h-12 shrink-0 items-center gap-2 rounded-[12px] bg-accent px-5 text-[15px] font-medium text-accent-ink hover:opacity-90">
              Try the demo <ArrowRight className="size-4" aria-hidden />
            </TransitionLink>
          </div></Reveal>
        </section>
      </main>

      <footer className="border-t border-rule">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-[13px] text-ink-3 sm:px-8">
          <p>
            Built by <a href="https://shivanipuram.me" className="text-ink-2 underline underline-offset-2 hover:text-ink">Shivani Puram</a>.
            All companies, initiatives and figures in the demo are fictional.
          </p>
          <p className="flex items-center gap-4">
            <a href={SOURCE} className="flex items-center gap-1.5 hover:text-ink"><Code2 className="size-4" aria-hidden /> Source</a>
            <a href="/api-docs" className="hover:text-ink">API documentation</a>
          </p>
        </div>
      </footer>
    </div>
  );
}
