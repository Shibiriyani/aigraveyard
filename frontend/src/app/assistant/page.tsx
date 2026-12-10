"use client";

import { AssistantWorkbench } from "@/components/Assistant";
import { PageHeader, Panel } from "@/components/ui";

export default function AssistantPage() {
  return (
    <>
      <PageHeader title="Strategy assistant"
        description="Optional AI help for drafting and reviewing. It reads this workspace's saved evaluation results and must not invent figures; every number it quotes is checked against them." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <AssistantWorkbench />
        <Panel title="How the assistant is kept honest">
          <ul className="flex list-disc flex-col gap-2 pl-4 text-[13px] text-ink-2">
            <li>Scores, financial metrics and recommendations always come from the deterministic engine. The assistant explains them; it cannot change them.</li>
            <li>It receives only this workspace&apos;s saved results, never other visitors&apos; data.</li>
            <li>Every figure in its answer is compared with the saved results. Anything that does not match is flagged as unverified.</li>
            <li>Its output is labelled, shown as plain text and never saved into an evaluation or report.</li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
