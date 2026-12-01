import type { Metadata } from "next";
import SopCreationGate from "@/features/sop-generator/components/SopCreationGate";
import TextNewSopClient from "./TextNewSopClient";

export const metadata: Metadata = { title: "Describe it, New SOP" };

/** Hard cap on the handed-over prompt. It arrives in a URL, and a URL is
 *  attacker-controlled: without a cap someone could push an arbitrarily long
 *  string straight into a Claude call. */
const MAX_PROMPT = 400;

interface NewSopTextPageProps {
  searchParams: Promise<{ prompt?: string; dept?: string; onboarding?: string }>;
}

export default async function NewSopTextPage({
  searchParams,
}: NewSopTextPageProps): Promise<JSX.Element> {
  const { prompt, dept, onboarding } = await searchParams;

  const initialContent = prompt?.trim().slice(0, MAX_PROMPT) || undefined;
  const department = dept?.trim().slice(0, 60) || undefined;
  const fromOnboarding = onboarding === "1";

  return (
    <SopCreationGate>
      {(plan) => (
        <TextNewSopClient
          plan={plan}
          initialContent={initialContent}
          department={department}
          // Only skip the confirming click when onboarding sent them, where
          // choosing the process was already that click.
          autoStart={fromOnboarding && !!initialContent}
          fromOnboarding={fromOnboarding}
        />
      )}
    </SopCreationGate>
  );
}
