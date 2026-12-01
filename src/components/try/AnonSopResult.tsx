"use client";

import Link from "next/link";
import { useState, useCallback } from "react";
import { Lock, Pencil } from "lucide-react";
import SopDraftEditor from "@/features/sop-generator/components/SopDraftEditor";
import { parkAnonDraft } from "@/app/actions/anon/anon-draft";
import type { SopDraft } from "@/features/sop-generator/types";
import styles from "@/app/try/try.module.css";
import { trackSignupClicked, trackSaveFailed, type TryMethod } from "@/lib/analytics";
import { storeDraft } from "@/lib/try-engagement";

/**
 * The generated SOP, shown in full and fully editable to a visitor with no
 * account.
 *
 * Nothing is blurred, truncated, or read-only. Editing is free; only *saving*
 * needs an account. That ordering is deliberate — someone who reorders steps,
 * fixes wording, and adds a branch has made the document theirs, and the
 * signup ask lands on an artifact they're invested in rather than on a
 * promise.
 *
 * Reuses the real SopDraftEditor rather than a cut-down public copy: it takes
 * only `draft`/`onStartOver`/`onSave` and calls no server actions, so a
 * logged-out visitor gets the identical editing surface a paying customer
 * does — including screen-recording screenshots and narration.
 */

interface AnonSopResultProps {
  draft: SopDraft;
  onStartOver: () => void;
  /** Free generations left today, when the server reported it. */
  remaining?: number;
  /** Creation method that produced this draft, for conversion attribution. */
  method: TryMethod;
}

export function AnonSopResult({
  draft,
  onStartOver,
  remaining,
  method,
}: AnonSopResultProps): JSX.Element {
  const [parking, setParking] = useState(false);
  const [parkError, setParkError] = useState<string | null>(null);

  /**
   * Parks the *edited* draft the editor hands back — not the original
   * generation — then sends them to signup. The cookie parkAnonDraft sets
   * survives the OAuth round-trip, which a query param would not.
   */
  const handleSave = useCallback(async (edited: SopDraft) => {
    setParking(true);
    setParkError(null);
    // The real conversion moment: an anonymous draft exists and they want to
    // keep it. Fired before the network call so a parking failure does not lose
    // the signal that intent was there.
    trackSignupClicked(method);
    try {
      const result = await parkAnonDraft(edited);
      if (result.error) {
        setParking(false);
        setParkError(result.error);
        trackSaveFailed(method, "rejected", result.code);
        return;
      }
      // Parked server-side now, so drop the local copy — otherwise coming
      // back to /try after signing up would resurrect a draft that's already
      // been claimed.
      storeDraft(null);
      window.location.href = "/signup?redirect=%2Fclaim";
    } catch {
      // A server action that throws rather than returning `{ error }` would
      // otherwise leave `parking` true forever, freezing the button on
      // "Saving your SOP…" with no explanation. The draft is deliberately left
      // in local storage here: it is the only remaining copy.
      setParking(false);
      setParkError(
        "Couldn't reach the server to save that. Your SOP is still here, so you can try again."
      );
      trackSaveFailed(method, "threw");
    }
  }, [method]);

  return (
    <div className={styles.result}>
      <div className={styles.resultBanner}>
        <Pencil size={16} aria-hidden="true" />
        <span>
          {draft.inputType === "manual"
            ? "Write your steps below: rich text, decision branches, images, the lot. Saving is the only part that needs an account."
            : "Your SOP is ready, and it's yours to edit. Change any step, reorder them, add a decision branch. Saving is the only part that needs an account."}
        </span>
      </div>

      {/* data-ph-mask: the generated SOP is the visitor's own process content,
          rendered as rich text rather than inputs, so `maskAllInputs` does not
          cover it. Matched by `maskTextSelector` in posthog-client.ts. */}
      <div className={styles.editorShell} data-ph-mask>
        <SopDraftEditor
          draft={draft}
          onStartOver={onStartOver}
          onSave={handleSave}
          isSaving={parking}
          cancelLabel="Start over"
          saveLabel="Save to a free account"
          savingLabel="Saving your SOP…"
          recoveryNamespace="try"
          // Rendered inside the editor's own footer rather than after the
          // shell below. The editor is the full height of a generated SOP, so
          // an error placed after it is off-screen at the moment of the click.
          saveError={parkError}
        />
      </div>

      {/* No second save button — the editor's own footer is the single gate.
          This block only explains what that button buys. */}
      <div className={styles.saveNote}>
        <p className={styles.saveNoteText}>
          <Lock size={13} aria-hidden="true" className={styles.saveNoteIcon} />
          A free account keeps this in a searchable library, exports it to PDF
          or Word, and comes with two more SOPs. No card. We hold your edits
          for 30 days.
        </p>
        <div className={styles.saveSecondary}>
          {typeof remaining === "number" && (
            <span className={styles.remaining}>
              {remaining === 0
                ? "That was your last free one today"
                : `${remaining} free ${remaining === 1 ? "SOP" : "SOPs"} left today`}
            </span>
          )}
          <Link href="/pricing" className={styles.pricingLink}>
            See pricing
          </Link>
        </div>
      </div>
    </div>
  );
}
