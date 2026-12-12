"use client";

import { Component, type ReactNode } from "react";

/**
 * Keeps one landing-page widget's failure from taking down the whole page.
 * A crashed widget is replaced by a short notice (or nothing, for decorative pieces like the 3D scene).
 */
export class SectionBoundary extends Component<{ children: ReactNode; label?: string; silent?: boolean }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(`[AIgraveyard] ${this.props.label ?? "section"} failed:`, error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.silent) return null;
    return (
      <div role="status" className="rounded-[20px] border border-rule bg-panel p-8 text-[14px] text-ink-2">
        The {this.props.label ?? "section"} isn&apos;t available right now. Everything else on this page, and the demo itself, still works.
      </div>
    );
  }
}
