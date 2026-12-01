"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { MailCheck } from "lucide-react";
import { claimOnboarding, ONBOARDING_DESTINATION } from "@/features/auth/onboarding-handoff";
import styles from "./confirmed.module.css";

/**
 * The tab the emailed confirmation link opens.
 *
 * It does not continue into onboarding, and that is deliberate. The
 * established pattern for this (Stripe's email verification, and the
 * magic-link write-ups that document the same approach) is that the *original*
 * tab polls and carries on, while the tab opened from the email does nothing
 * but confirm and point back. Two reasons it wins:
 *
 *  - The original tab is where the person's context is. It already knows the
 *    signup they were in the middle of.
 *  - Whichever tab continues, the other one is left behind looking equally
 *    real. Making the emailed tab a visibly terminal "done, go back" screen is
 *    the only version where there is no ambiguity about which tab to use.
 *
 * An earlier version of this page tried `window.close()` and then took over
 * onboarding when the browser refused. Dropped: `window.close()` is ignored
 * for any tab a script did not open, which is every tab a mail client opens,
 * so the common path was a 900ms limbo followed by the thing the research says
 * not to do.
 *
 * "Continue here" stays, quieter, for the genuine case where there is no
 * original tab to go back to: the link was opened on a phone, or in a
 * different browser. It claims the onboarding role first so the other tab, if
 * one does exist, stands down instead of opening a second copy.
 */
export default function ConfirmedClient(): JSX.Element {
  const router = useRouter();
  const [going, setGoing] = useState(false);

  const handleContinueHere = useCallback(() => {
    setGoing(true);
    claimOnboarding();
    router.replace(ONBOARDING_DESTINATION);
  }, [router]);

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <MailCheck size={24} aria-hidden="true" className={styles.icon} />

        <h1 className={styles.title}>Email confirmed</h1>

        <p className={styles.body}>
          Go back to the tab where you signed up. It has already carried on, and
          your account is ready there.
        </p>

        <p className={styles.aside}>You can close this tab.</p>

        <div className={styles.fallback}>
          <p className={styles.fallbackText}>
            No longer have that tab, or opened this on a different device?
          </p>
          <button
            type="button"
            className={styles.fallbackButton}
            onClick={handleContinueHere}
            disabled={going}
          >
            {going ? "Opening…" : "Continue here instead"}
          </button>
        </div>
      </div>
    </main>
  );
}
