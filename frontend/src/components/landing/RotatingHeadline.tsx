"use client";

import { useEffect, useState } from "react";

const WORDS = [
  { text: "pay off", color: "var(--accent)" },
  { text: "stall", color: "var(--ink-3)" },
  { text: "flatline", color: "var(--coral)" },
];

/** The hero headline. Screen readers get one static sentence; the cycling word is decoration. */
export function RotatingHeadline() {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % WORDS.length), 2400);
    return () => clearInterval(t);
  }, []);
  const w = WORDS[i];
  return (
    <h1 id="hero-title" className="font-display text-[44px] leading-[1.02] font-semibold tracking-[-0.035em] sm:text-[60px]">
      <span className="sr-only">Know which AI bets will pay off before you fund them.</span>
      <span aria-hidden>
        Know which AI bets will{" "}
        <span className="relative inline-block whitespace-nowrap">
          <span key={w.text} className="anim-rise inline-block" style={{ color: w.color }}>{w.text}</span>
          <span className="absolute inset-x-0 -bottom-1 h-[3px] rounded-full" style={{ background: w.color }} />
        </span>{" "}
        before you fund them.
      </span>
    </h1>
  );
}
