"use client";

import { useCallback, useState, useTransition, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { MailCheck } from "lucide-react";
import { resendConfirmation } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import {
  onboardingClaimedElsewhere,
  clearOnboardingClaim,
  ONBOARDING_DESTINATION,
} from "@/features/auth/onboarding-handoff";
import styles from "./auth-form.module.css";

/**
 * What the visitor sees once the account exists but the confirmation mail has
 * not been clicked yet.
 *
 * This step is the largest single drop-off in any confirm-by-email signup, and
 * the screen it replaced was terminal: one grey sentence, no address shown, no
 * resend, and "you can close this tab", which is an instruction to leave. Every
 * addition here exists to answer a question that otherwise ends the signup:
 *
 *  - the address is echoed, so a typo is visible and fixable rather than an
 *    unexplained silence
 *  - resend covers the mail that was slow, filtered, or lost
 *  - the spam prompt is stated once, because it is where the mail usually is
 *  - "use a different email" returns to the form instead of stranding them
 */

interface ConfirmEmailNoticeProps {
  email: string;
  /** Returns to the signup form so a mistyped address can be corrected. */
  onUseDifferentEmail: () => void;
  /** Where to go once confirmed. Defaults to onboarding. */
  destination?: string;
}

/** How often to check. Frequent enough to feel immediate, rare enough that a
 *  forgotten open tab is not hammering the endpoint. */
const POLL_MS = 2500;
/** Give up after roughly five minutes. Past that they are not coming back to
 *  this tab, and an interval that runs forever is a battery cost with no user. */
const MAX_POLLS = 120;
/** Long enough for the confirmation tab to close or claim, short enough not to
 *  read as a stall. Must exceed that tab's own close grace period. */
const HANDOFF_GRACE_MS = 1400;

export default function ConfirmEmailNotice({
  email,
  onUseDifferentEmail,
  destination = ONBOARDING_DESTINATION,
}: ConfirmEmailNoticeProps): JSX.Element {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  /** The other tab could not close itself and took over. This tab must not
   *  open a second copy of onboarding on top of it. */
  const [handedOff, setHandedOff] = useState(false);

  // A leftover claim from an earlier signup in this browser would make this
  // tab stand down for a tab that no longer exists. The TTL covers most of it;
  // clearing on mount covers the rest.
  useEffect(() => {
    clearOnboardingClaim();
  }, []);

  /**
   * Watches for the confirmation happening somewhere else.
   *
   * The mail client decides which browser opens the link, and nothing here can
   * change that. What it can do is stop this tab being abandoned: when the link
   * is opened in the same browser, the session cookie it sets is visible here
   * too, so this tab can carry itself into onboarding rather than leaving the
   * person with two tabs and no idea which one is real.
   *
   * When the link is opened in a different browser or on a phone, this poll
   * simply never succeeds, which is why the manual continue link below is not
   * optional.
   */
  const polls = useRef(0);
  useEffect(() => {
    let cancelled = false;

    const id = window.setInterval(async () => {
      // Nothing is going to change while the tab is hidden and the person is
      // reading their email, and a background tab polling on a timer is how
      // you end up on someone's battery report.
      if (document.visibilityState !== "visible") return;

      if (polls.current >= MAX_POLLS) {
        window.clearInterval(id);
        return;
      }
      polls.current += 1;

      try {
        const res = await fetch("/api/auth/status", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { ready?: boolean };
        if (cancelled || !data.ready) return;

        window.clearInterval(id);
        setConfirmed(true);

        // Give the confirmation tab its moment to either close or claim the
        // onboarding role. Navigating instantly would race it and produce two
        // onboarding tabs, which is the exact mess this is meant to avoid.
        window.setTimeout(() => {
          if (cancelled) return;
          if (onboardingClaimedElsewhere()) {
            setHandedOff(true);
            return;
          }
          // `replace`, not `push`: the pending screen is not somewhere to come
          // back to with the browser's back button.
          router.replace(destination);
        }, HANDOFF_GRACE_MS);
      } catch {
        // Offline or a blocked request. The next tick tries again, and the
        // manual link is always there.
      }
    }, POLL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [router, destination]);

  const handleResend = useCallback(() => {
    setStatus(null);
    startTransition(async () => {
      const result = await resendConfirmation(email);
      // The provider rate-limits resends, so a failure here is usually "too
      // soon" rather than broken. Show its mapped copy as-is.
      setStatus(result.error ?? "Sent. It can take a minute to arrive.");
    });
  }, [email]);

  // The confirmation tab could not close itself, so it is now the onboarding
  // tab. Say where they are rather than leaving this one looking stuck.
  if (handedOff) {
    return (
      <div className={styles.successBox} role="status">
        <MailCheck size={22} aria-hidden="true" style={{ margin: "0 auto" }} />
        <p className={styles.successTitle}>You are confirmed</p>
        <p>Carry on in the tab that just opened. You can close this one.</p>
      </div>
    );
  }

  // Confirmed in another tab. Held for the moment it takes the redirect to
  // land, so the screen does not just sit there looking unchanged.
  if (confirmed) {
    return (
      <div className={styles.successBox} role="status">
        <MailCheck size={22} aria-hidden="true" style={{ margin: "0 auto" }} />
        <p className={styles.successTitle}>Confirmed. Taking you in.</p>
      </div>
    );
  }

  return (
    // `data-auth-wide` widens the surrounding AuthShell card. This state is
    // the only one in the auth flow that has to render a real email address,
    // and 24rem is too narrow for one. See AuthShell.module.css.
    <div className={styles.successBox} data-auth-wide>
      <MailCheck size={22} aria-hidden="true" style={{ margin: "0 auto" }} />

      <p className={styles.successTitle}>Confirm your email to finish</p>

      {/* The address sits on its own line rather than inline in the sentence.
          Inline, a real address wraps mid-string across two lines, which makes
          the one thing on this screen someone needs to proofread the hardest
          thing on it to read. */}
      <p>We sent a link to:</p>
      <p className={styles.successEmail}>{email}</p>
      <p>Click it and your account is ready. This page will carry on by itself.</p>

      <div className={styles.successActions}>
        <Button type="button" variant="outline" onClick={handleResend} disabled={isPending}>
          {isPending ? "Sending…" : "Resend the email"}
        </Button>
        <button type="button" className={styles.suggestionButton} onClick={onUseDifferentEmail}>
          Use a different email
        </button>
      </div>

      {/* aria-live so the resend result reaches a screen reader: nothing else
          on this screen changes, so there is no other cue that it worked. */}
      <p className={styles.successNote} aria-live="polite">
        {status ?? "Not there? Check your spam folder."}
      </p>

      {/* The escape hatch for the case the poll cannot cover: link opened on a
          phone, or in a different browser, so this tab will never see the
          session. Without it that person is stranded on a screen that has
          quietly promised to move on its own. */}
      <p className={styles.successNote}>
        Opened the link somewhere else?{" "}
        <button
          type="button"
          className={styles.suggestionButton}
          onClick={() => router.replace(destination)}
        >
          Continue here
        </button>
      </p>
    </div>
  );
}
