"use client";

import { useState, useCallback, useTransition } from "react";
import { useRouter } from "next/navigation";
import { dismissOnboardingResume } from "@/app/actions/onboarding";
import { trackOnboardingResumed } from "@/lib/analytics";
import { Button } from "@/components/ui/button";
import styles from "./resume.module.css";

interface ResumeCardProps {
  /** The process they had chosen, if they got that far. Null means they only
   *  answered the role question. */
  processLabel: string | null;
  /** How cold the return is, computed on the server from started_at. */
  gap: "same_day" | "next_day" | "later";
}

/**
 * Shown on the dashboard when someone started onboarding and left.
 *
 * A card in the page, never a modal and never an automatic redirect. Someone
 * who deliberately navigated to their dashboard has told you where they want
 * to be, and bouncing them back into a flow they abandoned is the product
 * arguing with them.
 *
 * "Not now" is permanent for the card, and does not touch the checklist or
 * the flow itself, which stays reachable at its own URL.
 */
export default function ResumeCard({ processLabel, gap }: ResumeCardProps): JSX.Element | null {
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const [pending, startTransition] = useTransition();

  const handleResume = useCallback(() => {
    trackOnboardingResumed(processLabel ? "process" : "role", gap);
    router.push("/dashboard/welcome");
  }, [router, processLabel, gap]);

  const handleDismiss = useCallback(() => {
    setHidden(true);
    startTransition(() => {
      void dismissOnboardingResume();
    });
  }, []);

  if (hidden) return null;

  return (
    <section className={styles.card} aria-labelledby="resume-heading">
      <div className={styles.body}>
        <h2 id="resume-heading" className={styles.title}>
          {processLabel
            ? `You were about to write ${processLabel}.`
            : "You have not written your first SOP yet."}
        </h2>
        <p className={styles.sub}>
          {processLabel
            ? "It takes about a minute. You get a full draft to edit, not a blank page."
            : "Pick a process and you get a full draft to edit in about a minute."}
        </p>
      </div>
      <div className={styles.actions}>
        <Button onClick={handleResume} disabled={pending} size="sm">
          {processLabel ? "Write it now" : "Pick a process"}
        </Button>
        <button
          type="button"
          className={styles.dismiss}
          onClick={handleDismiss}
          disabled={pending}
        >
          Not now
        </button>
      </div>
    </section>
  );
}
