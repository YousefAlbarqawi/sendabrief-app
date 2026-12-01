"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, X, Loader2 } from "lucide-react";
import { approveSopDraft } from "@/app/actions/approve-sop-draft";
import { rejectSopDraft } from "@/app/actions/reject-sop-draft";
import { stepDisplayTitle, stepType } from "@/features/sop-generator/lib/step-flow";
import { SopDiffView } from "./SopDiffView";
import type { SopDraft } from "@/features/sop-generator/types";
import type { SopDiffResult } from "@/features/sop-review/lib/diff-sop";
import styles from "./SopDraftReview.module.css";

interface SopDraftReviewProps {
  draftId: string;
  isNewSop: boolean;
  /** The submitter's name, or their email prefix when they have none. */
  submittedByLabel: string;
  submittedAt: string;
  /** True when the current viewer is also the person who submitted this draft. */
  isSubmitter: boolean;
  proposed: SopDraft;
  /** The live SOP's current content, for showing before values. Null for a new-SOP draft. */
  live: SopDraft | null;
  /** Structured before/after diff, present only when this draft edits an existing SOP. */
  diff: SopDiffResult | null;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ── Content preview (new-SOP branch) ────────────────────────────────────────

function ContentPreview({ draft }: { draft: SopDraft }): JSX.Element {
  return (
    <div className={styles.preview}>
      <h2 className={styles.previewTitle}>{draft.title}</h2>
      {draft.trigger && (
        <p className={styles.previewField}>
          <span className={styles.previewLabel}>Trigger</span>
          {draft.trigger}
        </p>
      )}
      {draft.roles.length > 0 && (
        <p className={styles.previewField}>
          <span className={styles.previewLabel}>Roles</span>
          {draft.roles.join(", ")}
        </p>
      )}
      <ol className={styles.stepList}>
        {draft.steps.map((s) => (
          <li key={s.id ?? s.order} className={styles.previewStep}>
            <span className={styles.stepNum}>{s.order}</span>
            <span className={styles.stepBody}>
              <span>{stepDisplayTitle(s)}</span>
              {stepType(s) !== "step" && (
                <span className={styles.stepTypeBadge}>{stepType(s) === "decision" ? "Decision" : "End"}</span>
              )}
            </span>
          </li>
        ))}
      </ol>
      {draft.notes && (
        <p className={styles.previewField}>
          <span className={styles.previewLabel}>Notes</span>
          {draft.notes}
        </p>
      )}
      {draft.definitions.length > 0 && (
        <div>
          <span className={styles.previewLabel}>Definitions</span>
          <dl className={styles.definitionList}>
            {draft.definitions.map((d) => (
              <p key={d.term} className={styles.definitionRow}>
                <span className={styles.definitionTerm}>{d.term}: </span>
                {d.definition}
              </p>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

export function SopDraftReview({
  draftId,
  isNewSop,
  submittedByLabel,
  submittedAt,
  isSubmitter,
  proposed,
  live,
  diff,
}: SopDraftReviewProps): JSX.Element {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [showRejectNote, setShowRejectNote] = useState(false);

  const handleApprove = useCallback(async () => {
    setIsSubmitting("approve");
    setError(null);
    const result = await approveSopDraft(draftId);
    setIsSubmitting(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    router.push("/dashboard/team");
  }, [draftId, router]);

  const handleReject = useCallback(async () => {
    setIsSubmitting("reject");
    setError(null);
    const result = await rejectSopDraft(draftId, reviewNote);
    setIsSubmitting(null);
    if (result.error) {
      setError(result.error);
      return;
    }
    router.push("/dashboard/team");
  }, [draftId, reviewNote, router]);

  return (
    <div className={styles.page}>
      <Link href="/dashboard/team" className={styles.backLink}>
        ← Back to team
      </Link>

      <h1 className={styles.title}>Review SOP draft</h1>
      <p className={styles.meta}>
        Submitted by {submittedByLabel || "a member"} · {formatDate(submittedAt)}
      </p>

      {isNewSop ? (
        <>
          <div className={styles.newSopBanner}>
            This user needs approval to create a completely new SOP.
          </div>
          <ContentPreview draft={proposed} />
        </>
      ) : diff ? (
        <SopDiffView diff={diff} before={live} after={proposed} />
      ) : null}

      {error && <p className={styles.error}>{error}</p>}

      {isSubmitter && (
        <p className={styles.error}>
          You submitted this change, so another approver needs to review it.
        </p>
      )}

      {showRejectNote && (
        <textarea
          className={styles.rejectNoteInput}
          placeholder="Optional note explaining the rejection…"
          value={reviewNote}
          onChange={(e) => setReviewNote(e.target.value)}
          rows={3}
        />
      )}

      <div className={styles.actions}>
        {!isSubmitter && (
          <button
            type="button"
            className={styles.approveBtn}
            onClick={handleApprove}
            disabled={isSubmitting !== null}
          >
            {isSubmitting === "approve" ? (
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <Check size={14} aria-hidden="true" />
            )}
            Approve
          </button>
        )}
        <button
          type="button"
          className={styles.rejectBtn}
          onClick={() => (showRejectNote ? handleReject() : setShowRejectNote(true))}
          disabled={isSubmitting !== null}
        >
          {isSubmitting === "reject" ? (
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
          ) : (
            <X size={14} aria-hidden="true" />
          )}
          {showRejectNote ? "Confirm reject" : "Reject"}
        </button>
      </div>
    </div>
  );
}
