import type { Metadata } from "next";
import SopCreationGate from "@/features/sop-generator/components/SopCreationGate";
import NewSopPickerContent from "@/features/sop-generator/components/NewSopPickerContent";

export const metadata: Metadata = { title: "New SOP" };

export default async function NewSopPickerPage(): Promise<JSX.Element> {
  return (
    <SopCreationGate>
      {() => <NewSopPickerContent />}
    </SopCreationGate>
  );
}
