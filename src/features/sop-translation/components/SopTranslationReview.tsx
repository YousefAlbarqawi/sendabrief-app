"use client";

import { useMemo, useState, useCallback } from "react";
import { SopDiffView } from "@/features/sop-review/components/SopDiffView";
import { diffSopDraft } from "@/features/sop-review/lib/diff-sop";
import SopDraftEditor from "@/features/sop-generator/components/SopDraftEditor";
import { approveSopTranslation } from "@/app/actions/approve-sop-translation";
import { deleteSopTranslation } from "@/app/actions/delete-sop-translation";
import { translationToDraft } from "@/features/sop-translation/lib/translation-to-draft";
import { localeLabel } from "@/lib/sop-translation-locales";
import type { SopTranslationRow } from "@/app/actions/get-sop-translations";
import type { SopDraft } from "@/features/sop-generator/types";
import styles from "./SopTranslationReview.module.css";

interface SopTranslationReviewProps {
  translation: SopTranslationRow;
  currentDraft: SopDraft;
  canApprove: boolean;
  onApproved: () => void;
  onDeleted: () => void;
  /** Lets the parent show this translation's content in the Steps tab as a
   *  client-side-only preview (not persisted, resets on refresh). Only
   *  offered once a translation is published — previewing an unreviewed AI
   *  draft as "the original" would defeat the review gate's purpose. */
  onPreviewAsOriginal?: (translation: SopTranslationRow) => void;
}

export function SopTranslationReview({
  translation,
  currentDraft,
  canApprove,
  onApproved,
  onDeleted,
  onPreviewAsOriginal,
}: SopTranslationReviewProps): JSX.Element {
  const [editing, setEditing] = useState(false);
  const [editedDraft, setEditedDraft] = useState<SopDraft | null>(null);
  const [isApproving, setIsApproving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const translationDraft = useMemo(
    () => editedDraft ?? translationToDraft(translation),
    [translation, editedDraft]
  );

  const diff = useMemo(() => diffSopDraft(currentDraft, translationDraft), [currentDraft, translationDraft]);

  const handleSaveEdit = useCallback((draft: SopDraft) => {
    setEditedDraft(draft);
    setEditing(false);
  }, []);

  const handleApprove = useCallback(async () => {
    setIsApproving(true);
    setError(null);
    const result = await approveSopTranslation(
      translation.id,
      editedDraft
        ? {
            title: editedDraft.title,
            trigger: editedDraft.trigger,
            steps: editedDraft.steps,
            roles: editedDraft.roles,
            notes: editedDraft.notes,
            definitions: editedDraft.definitions,
          }
        : undefined
    );
    setIsApproving(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    onApproved();
  }, [translation.id, editedDraft, onApproved]);

  const handleDelete = useCallback(async () => {
    setIsDeleting(true);
    setError(null);
    const result = await deleteSopTranslation(translation.id);
    setIsDeleting(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    onDeleted();
  }, [translation.id, onDeleted]);

  if (editing) {
    return (
      <div className={styles.review}>
        <SopDraftEditor
          draft={translationDraft}
          onStartOver={() => setEditing(false)}
          onSave={handleSaveEdit}
          cancelLabel="Cancel"
          saveLabel="Save edits"
        />
      </div>
    );
  }

  return (
    <div className={styles.review}>
      <div className={styles.reviewHeader}>
        <span className={styles.reviewMeta}>
          Reviewing {localeLabel(translation.locale)} translation
          {translation.status === "stale" && " (source has changed since this was generated)"}
        </span>
        <div className={styles.reviewActions}>
          {translation.status === "published" && onPreviewAsOriginal && (
            <button type="button" className={styles.btn} onClick={() => onPreviewAsOriginal(translation)}>
              Preview as original
            </button>
          )}
          {canApprove && (
            <>
              <button type="button" className={styles.btn} onClick={() => setEditing(true)}>
                Edit translation
              </button>
              <button type="button" className={`${styles.btn} ${styles.btnDanger}`} onClick={handleDelete} disabled={isDeleting}>
                {isDeleting ? "Removing…" : "Delete"}
              </button>
              <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={handleApprove} disabled={isApproving}>
                {isApproving ? "Publishing…" : translation.status === "published" ? "Republish" : "Approve & publish"}
              </button>
            </>
          )}
        </div>
      </div>

      {translation.status === "stale" && (
        <p className={styles.staleNotice}>
          The source SOP has changed since this translation was generated. Review the differences below, then re-approve or delete and re-translate.
        </p>
      )}

      {error && <p className={styles.errorBanner}>{error}</p>}

      <div className={styles.reviewBody}>
        <SopDiffView
          diff={diff}
          before={currentDraft}
          after={translationDraft}
          beforeLabel="Original"
          afterLabel={localeLabel(translation.locale)}
        />
      </div>
    </div>
  );
}

export default SopTranslationReview;
