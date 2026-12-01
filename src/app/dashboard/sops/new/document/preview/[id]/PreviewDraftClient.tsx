"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import SopDraftEditor from "@/features/sop-generator/components/SopDraftEditor";
import ConflictModal from "@/features/conflict-resolution/components/ConflictModal";
import { useSopDraftFlow } from "@/features/sop-generator/hooks/useSopDraftFlow";
import { previewDraftKey } from "@/features/sop-generator/lib/preview-handoff";
import type { SopDraft } from "@/features/sop-generator/types";
import { getPlanLimits } from "@/lib/plan-gates";
import type { PlanTier } from "@/types/supabase";
import pageStyles from "../../../new-sop.module.css";

interface PreviewDraftClientProps {
  id: string;
  plan: PlanTier;
}

/**
 * Hosts a single draft (handed off via localStorage from DocumentUploadForm's
 * "Review" button, see preview-handoff.ts) in its own tab, so reviewing a
 * generated SOP never replaces the original upload page the user came from.
 */
export default function PreviewDraftClient({ id, plan }: PreviewDraftClientProps): JSX.Element {
  const [loadState, setLoadState] = useState<"loading" | "not-found" | "ready">("loading");
  const [discarded, setDiscarded] = useState(false);
  const flow = useSopDraftFlow({ method: "document" });
  const hasLoaded = useRef(false);

  useEffect(() => {
    if (hasLoaded.current) return;
    hasLoaded.current = true;

    let draft: SopDraft | null = null;
    try {
      const raw = window.localStorage.getItem(previewDraftKey(id));
      if (raw) draft = JSON.parse(raw) as SopDraft;
    } catch {
      draft = null;
    }

    // One-time handoff - clear it immediately so it doesn't linger in
    // storage or get reused if this tab is reloaded.
    try {
      window.localStorage.removeItem(previewDraftKey(id));
    } catch {
      // Nothing to do if storage is unavailable.
    }

    if (!draft) {
      setLoadState("not-found");
      return;
    }
    flow.handleDraftReady(draft);
    setLoadState("ready");
    // Only ever run this once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loadState === "loading") {
    return <div className={pageStyles.wrapper} />;
  }

  if (discarded) {
    return (
      <div className={pageStyles.wrapper}>
        <div className={pageStyles.header}>
          <Link href="/dashboard/sops/new/document" className={pageStyles.backLink}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6" />
            </svg>
            Upload another document
          </Link>
        </div>
        <h1 className={pageStyles.heading}>Draft discarded</h1>
        <p className={pageStyles.subheading}>
          This tab&apos;s draft was discarded and wasn&apos;t saved. Your original upload tab is
          untouched - you can close this one.
        </p>
      </div>
    );
  }

  if (loadState === "not-found" || !flow.draft) {
    return (
      <div className={pageStyles.wrapper}>
        <div className={pageStyles.header}>
          <Link href="/dashboard/sops/new/document" className={pageStyles.backLink}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6" />
            </svg>
            Back to document upload
          </Link>
        </div>
        <h1 className={pageStyles.heading}>This preview has expired</h1>
        <p className={pageStyles.subheading}>
          This tab lost track of the draft it was meant to show - most likely it was already
          opened once before, or this tab was reloaded. Go back to the original upload tab and
          click &quot;Review&quot; again.
        </p>
      </div>
    );
  }

  return (
    <>
      {flow.conflictingSop && flow.pendingDraft && (
        <ConflictModal
          existing={flow.conflictingSop}
          draft={flow.pendingDraft}
          plan={plan}
          reason={flow.conflictReason}
          isUpdating={flow.isUpdating}
          onUpdateExisting={flow.handleUpdateExisting}
          onSaveAsNew={flow.handleSaveAsNew}
          onDiscard={flow.handleDiscardConflict}
        />
      )}

      <div className={pageStyles.wrapper}>
        <div className={pageStyles.header}>
          <Link href="/dashboard/sops/new/document" className={pageStyles.backLink}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6" />
            </svg>
            Upload another document
          </Link>
        </div>
        <h1 className={pageStyles.heading}>Review your SOP draft</h1>
        <p className={pageStyles.subheading}>
          Review and edit the draft. Adjust steps, roles, and details before saving. Your
          original upload tab is untouched - you can close this one any time.
        </p>
        {flow.saveError && <p className={pageStyles.saveError}>{flow.saveError}</p>}
        <div style={{ marginTop: "1.5rem" }}>
          <SopDraftEditor
            draft={flow.draft}
            onStartOver={() => setDiscarded(true)}
            onSave={flow.handleSave}
            isSaving={flow.isSaving}
            showReviewSchedule
            cancelLabel="Discard"
            savingLabel={flow.isDetecting ? "Checking for duplicates…" : "Saving…"}
            sopLinking={
              getPlanLimits(plan).sopLinks ? { currentSopId: null } : undefined
            }
          />
        </div>
      </div>
    </>
  );
}
