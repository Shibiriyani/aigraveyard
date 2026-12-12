"use client";

import Link from "next/link";
import { TransitionLink } from "./TransitionLink";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, Bot, Columns3, LayoutDashboard, LineChart, ListChecks, Menu, Moon, RotateCcw, SlidersHorizontal, Sun, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { announceWorkspaceChange, ApiError, post } from "@/lib/api";
import { Button, cx } from "./ui";

const NAV = [
  { href: "/overview", label: "Overview", Icon: LayoutDashboard },
  { href: "/initiatives", label: "Opportunity inventory", Icon: ListChecks },
  { href: "/financials", label: "Financial intelligence", Icon: LineChart },
  { href: "/compare", label: "Compare", Icon: Columns3 },
  { href: "/assistant", label: "Strategy assistant", Icon: Bot },
  { href: "/settings", label: "Evaluation framework", Icon: SlidersHorizontal },
  { href: "/methodology", label: "Methodology", Icon: BookOpen },
];

export function BrandMark({ className }: { className?: string }) {
  // Arch monogram: an "A" shaped like a headstone arch, with an "I" as its doorway.
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden style={{ viewTransitionName: "brand-mark" }}>
      <path d="M26 110V58a34 34 0 0 1 68 0v52" fill="none" stroke="currentColor" strokeWidth="11" strokeLinejoin="round" />
      <path d="M26 74h68" stroke="currentColor" strokeWidth="9" />
      <path d="M60 88v22" stroke="var(--accent)" strokeWidth="11" />
      <circle cx="60" cy="48" r="6" fill="var(--accent)" />
    </svg>
  );
}

function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    setTheme((document.documentElement.dataset.theme as "light" | "dark") ?? "light");
  }, []);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <Button variant="ghost" aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`}
      onClick={() => {
        document.documentElement.dataset.theme = next;
        try { localStorage.setItem("aigraveyard.theme", next); } catch { /* ignore */ }
        setTheme(next);
      }}>
      {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}

function DemoBar() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function reset() {
    setBusy(true);
    setMsg(null);
    try {
      await post("/api/demo/reset");
      setMsg("Demo reset to the original eight sample initiatives.");
      announceWorkspaceChange();
      router.push("/overview");
    } catch (e) {
      setMsg(e instanceof ApiError ? e.messages.join(" ") : "Reset failed.");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <section aria-label="Demo workspace notice" className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-rule bg-sunk px-5 py-2 text-[12.5px] text-ink-2 lg:px-8">
      <p className="flex-1">
        <span className="font-semibold text-ink">Demo workspace.</span> Northbridge Meridian Group and all of its initiatives are
        fictional. Your changes are private to this browser.
      </p>
      <div aria-live="polite" className="text-ink">{msg}</div>
      {confirming ? (
        <span className="flex items-center gap-2">
          <span>Discard your changes?</span>
          <Button variant="danger" busy={busy} onClick={reset}>Reset demo</Button>
          <Button variant="ghost" onClick={() => setConfirming(false)}>Cancel</Button>
        </span>
      ) : (
        <Button variant="ghost" onClick={() => setConfirming(true)}><RotateCcw className="size-3.5" /> Reset demo</Button>
      )}
    </section>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  // The landing page has its own header and no demo workspace chrome.
  if (path === "/") return <>{children}</>;
  const active = (href: string) => path.startsWith(href);

  const nav = (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, Icon }) => (
        <Link key={href} href={href} aria-current={active(href) ? "page" : undefined}
          className={cx("flex items-center gap-2.5 rounded-[8px] px-2.5 py-[7px] text-[13.5px]",
            active(href) ? "bg-panel font-semibold text-ink ring-1 ring-rule" : "text-ink-2 hover:bg-panel/60 hover:text-ink")}>
          <Icon className={cx("size-4", active(href) ? "text-accent" : "text-ink-3")} aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );

  const brand = (
    <TransitionLink href="/" className="flex items-start gap-2.5">
      <BrandMark className="mt-0.5 size-7 shrink-0 text-ink" />
      <span>
        <span className="block font-display text-[17px] leading-tight font-semibold tracking-[-0.02em]" style={{ viewTransitionName: "brand-word" }}><span className="text-accent">AI</span>graveyard</span>
        <span className="block text-[11.5px] leading-tight text-ink-3">AI Investment &amp; Opportunity Intelligence</span>
      </span>
    </TransitionLink>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-panel focus:p-2">Skip to content</a>
      <aside aria-label="Sidebar" className="hidden border-r border-rule lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:gap-7 lg:px-4 lg:py-5">
        {brand}
        {nav}
        <div className="mt-auto flex items-center justify-between border-t border-rule pt-3 text-[12px] text-ink-3">
          <a href="/api-docs" target="_blank" rel="noreferrer" className="hover:text-ink">API documentation</a>
          <ThemeToggle />
        </div>
      </aside>

      <div className="min-w-0">
        <div className="flex items-center justify-between border-b border-rule px-4 py-3 lg:hidden">
          {brand}
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Button variant="ghost" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? <X className="size-4" /> : <Menu className="size-4" />}
            </Button>
          </div>
        </div>
        {open && <div className="border-b border-rule px-3 py-3 lg:hidden">{nav}</div>}
        <DemoBar />
        <main id="main" className="mx-auto max-w-[1320px] px-4 py-6 sm:px-5 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
