"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { InitiativeWizard } from "@/components/InitiativeWizard";

function Edit() {
  const { id } = useParams<{ id: string }>();
  const step = Number(useSearchParams().get("step") ?? 1);
  return <InitiativeWizard key={id} initiativeId={id} initialStep={step >= 1 && step <= 6 ? step : 1} />;
}

export default function EditInitiative() {
  return <Suspense><Edit /></Suspense>;
}
