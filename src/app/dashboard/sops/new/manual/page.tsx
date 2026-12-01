import type { Metadata } from "next";
import SopCreationGate from "@/features/sop-generator/components/SopCreationGate";
import { getTeams } from "@/app/actions/get-teams";
import ManualNewSopClient from "./ManualNewSopClient";

export const metadata: Metadata = { title: "Write manually, New SOP" };

export default async function NewSopManualPage(): Promise<JSX.Element> {
  const { teams } = await getTeams();

  return (
    <SopCreationGate>
      {(plan) => <ManualNewSopClient plan={plan} teams={teams ?? []} />}
    </SopCreationGate>
  );
}
