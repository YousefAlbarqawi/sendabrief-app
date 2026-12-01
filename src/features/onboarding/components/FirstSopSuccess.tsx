"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import { Check, Copy, Download, Plus, X } from "lucide-react";
import { generateShareToken } from "@/app/actions/generate-share-token";
import { trackFirstSopSent, trackChecklistItemCompleted } from "@/lib/analytics";
import { CADENCE_LABELS } from "@/lib/review-cadence";
import type { ReviewCadence } from "@/types/supabase";
import styles from "./first-sop.module.css";

interface FirstSopSuccessProps {
  sopId: string;
  /** Existing token, when one somehow already exists. Saves a round trip. */
  initialShareToken: string | null;
  /** First name, resolved through lib/display-name on the server. */
  firstName: string;
  /**
   * The cadence actually stored on the SOP, not the creation flow's default.
   * "none" when the user unticked the review field, in which case the line
   * about it is omitted rather than reworded.
   */
  reviewCadence: ReviewCadence;
}

/**
 * Shown once, directly after the first SOP is saved.
 *
 * The peak-end rule says the end of an experience is what gets remembered,
 * and the end of onboarding used to be a redirect to a list with one row on
 * it. This is the payoff moment, so it names what just happened and offers
 * the two things that make the SOP worth having: getting it to someone, and
 * writing the next one.
 *
 * Both actions here are on the free plan. Nothing on this panel is a paywall,
 * because charging at the exact moment value lands is how you teach someone
 * that value arriving means a bill arriving.
 */
export default function FirstSopSuccess({
  sopId,
  initialShareToken,
  firstName,
  reviewCadence,
}: FirstSopSuccessProps): JSX.Element | null {
  const [hidden, setHidden] = useState(false);
  const [token, setToken] = useState<string | null>(initialShareToken);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleShare = useCallback(async () => {
    setError(null);

    let active = token;
    if (!active) {
      setBusy(true);
      const result = await generateShareToken(sopId);
      setBusy(false);
      if (result.error || !result.shareToken) {
        setError("Could not create the link. Please try again from the Share button above.");
        return;
      }
      active = result.shareToken;
      setToken(active);
    }

    try {
      await navigator.clipboard.writeText(`${window.location.origin}/share/${active}`);
      setCopied(true);
      // The link exists either way; only the clipboard step can fail.
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("The link is ready, but your browser blocked the copy. Use the Share button above.");
    }

    trackFirstSopSent("share_link");
    trackChecklistItemCompleted("share_it");
  }, [sopId, token]);

  const handleExport = useCallback(() => {
    trackFirstSopSent("pdf");
  }, []);

  if (hidden) return null;

  return (
    <section className={styles.panel} aria-labelledby="first-sop-heading">
      <button
        type="button"
        className={styles.close}
        onClick={() => setHidden(true)}
        aria-label="Hide this message"
      >
        <X size={16} aria-hidden="true" />
      </button>

      <span className={styles.badge}>
        <Check size={14} strokeWidth={3} aria-hidden="true" />
      </span>

      <h2 id="first-sop-heading" className={styles.title}>
        That is live in your library, {firstName}.
      </h2>
      <p className={styles.body}>
        Worth doing while it is fresh: read the steps as if you were the person following
        them, and get it to whoever needs it. Both of these are on the free plan.
      </p>

      {/* Stated, not asked. The schedule is already set by the time anyone
          reads this, so there is no decision to make here, and the peak moment
          is the right place to tell someone the thing that separates this from
          a document in a folder. Omitted entirely when the cadence is "none",
          rather than turned into a prompt to go and set one: this panel is
          deliberately two actions and no upsell. */}
      {reviewCadence !== "none" && (
        <p className={styles.body}>
          It is also set to re-check itself{" "}
          <strong>{CADENCE_LABELS[reviewCadence].toLowerCase()}</strong>. When it comes
          due you get an email, and confirming it is still accurate takes one click. That
          is how it stays true once you have stopped thinking about it.
        </p>
      )}

      <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={() => void handleShare()} disabled={busy}>
          {copied ? (
            <>
              <Check size={15} aria-hidden="true" />
              Link copied
            </>
          ) : (
            <>
              <Copy size={15} aria-hidden="true" />
              {busy ? "Creating the link…" : "Copy a share link"}
            </>
          )}
        </button>

        {/* No target="_blank": the route sends Content-Disposition attachment,
            so the browser downloads in place. Opening a tab for it just leaves
            a blank one behind. */}
        <a className={styles.secondary} href={`/api/sops/${sopId}/pdf`} onClick={handleExport} download>
          <Download size={15} aria-hidden="true" />
          Download the PDF
        </a>

        <Link className={styles.secondary} href="/dashboard/sops/new">
          <Plus size={15} aria-hidden="true" />
          Write another one
        </Link>
      </div>

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <p className={styles.note} aria-live="polite">
        {token
          ? "Anyone with the link can read it. No account needed, and you can revoke it any time."
          : "A share link is a read-only page anyone can open, with no account."}
      </p>
    </section>
  );
}
