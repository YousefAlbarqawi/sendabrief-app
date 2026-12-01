import type { Metadata } from "next";
import SopCreationGate from "@/features/sop-generator/components/SopCreationGate";
import DocumentNewSopClient from "./DocumentNewSopClient";

export const metadata: Metadata = { title: "Upload document, New SOP" };

// Allow up to 60s for parsing + Claude generation
export const maxDuration = 60;

export default async function NewSopDocumentPage(): Promise<JSX.Element> {
  return <SopCreationGate>{(plan) => <DocumentNewSopClient plan={plan} />}</SopCreationGate>;
}
