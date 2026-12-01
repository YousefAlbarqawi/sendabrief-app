import type { Metadata } from "next";
import SopCreationGate from "@/features/sop-generator/components/SopCreationGate";
import PreviewDraftClient from "./PreviewDraftClient";

export const metadata: Metadata = { title: "Review SOP draft" };

interface PreviewDraftPageProps {
  params: { id: string };
}

export default async function PreviewDraftPage({ params }: PreviewDraftPageProps): Promise<JSX.Element> {
  return (
    <SopCreationGate>{(plan) => <PreviewDraftClient id={params.id} plan={plan} />}</SopCreationGate>
  );
}
