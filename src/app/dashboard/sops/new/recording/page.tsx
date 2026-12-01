import type { Metadata } from "next";
import SopCreationGate from "@/features/sop-generator/components/SopCreationGate";
import RecordingNewSopClient from "./RecordingNewSopClient";

export const metadata: Metadata = { title: "Screen recording, New SOP" };

export default async function NewSopRecordingPage(): Promise<JSX.Element> {
  return <SopCreationGate>{(plan) => <RecordingNewSopClient plan={plan} />}</SopCreationGate>;
}
