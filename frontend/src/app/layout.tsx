import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { TransitionResolver } from "@/components/TransitionLink";

export const metadata: Metadata = {
  title: { default: "AIgraveyard", template: "%s · AIgraveyard" },
  description: "AI Investment & Opportunity Intelligence: explainable scoring, financial analysis and risk-adjusted recommendations for AI initiatives.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

// Applies the saved theme (dark by default) before first paint, so there is no flash.
const themeScript = `try{var t=localStorage.getItem("aigraveyard.theme");if(t!=="light"&&t!=="dark"){t="dark"}document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <TransitionResolver />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
