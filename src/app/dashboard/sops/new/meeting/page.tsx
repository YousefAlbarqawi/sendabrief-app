import type { Metadata } from "next";
import SopCreationGate from "@/features/sop-generator/components/SopCreationGate";
import MeetingNewSopClient from "./MeetingNewSopClient";

export const metadata: Metadata = { title: "Meeting recording, New SOP" };

export default function NewSopMeetingPage(): JSX.Element {
  return (
    <SopCreationGate>
      {(plan) => <MeetingNewSopClient plan={plan} />}
    </SopCreationGate>
  );
}
