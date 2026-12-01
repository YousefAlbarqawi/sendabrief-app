"use client";

import MeetingSopForm from "@/features/sop-generator/components/MeetingSopForm";
import SopDraftEditor from "@/features/sop-generator/components/SopDraftEditor";
import ConflictModal from "@/features/conflict-resolution/components/ConflictModal";
import { useSopDraftFlow } from "@/features/sop-generator/hooks/useSopDraftFlow";
import { getPlanLimits } from "@/lib/plan-gates";
import type { PlanTier } from "@/types/supabase";
import pageStyles from "../new-sop.module.css";
import styles from "./explainer.module.css";
import NewSopBackLink from "@/features/sop-generator/components/NewSopBackLink";

interface MeetingNewSopClientProps {
  plan: PlanTier;
}

export default function MeetingNewSopClient({ plan }: MeetingNewSopClientProps): JSX.Element {
  const flow = useSopDraftFlow({ method: "meeting" });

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
          <NewSopBackLink />
        </div>

        {flow.draft ? (
          <>
            <h1 className={pageStyles.heading}>Review your SOP draft</h1>
            <p className={pageStyles.subheading}>
              Review and edit the draft. Adjust steps, roles, and notes before saving.
            </p>
            {flow.saveError && <p className={pageStyles.saveError}>{flow.saveError}</p>}
            <div style={{ marginTop: "1.5rem" }}>
              <SopDraftEditor
                draft={flow.draft}
                onStartOver={flow.handleStartOver}
                onSave={flow.handleSave}
                isSaving={flow.isSaving}
                showReviewSchedule
                savingLabel={flow.isDetecting ? "Checking for duplicates…" : "Saving…"}
                sopLinking={
                  getPlanLimits(plan).sopLinks ? { currentSopId: null } : undefined
                }
              />
            </div>
          </>
        ) : (
          <>
            {/* ── Hero ────────────────────────────────────────────────────── */}
            <div className={styles.hero}>
              <div>
                <div className={styles.eyebrowRow}>
                  <span className={styles.eyebrow}>Meeting recording</span>
                </div>
                <h1 className={styles.heroTitle}>
                  Already walked through the process on a call? Don&apos;t redo it
                </h1>
                <p className={styles.heroBody}>
                  Paste a transcript you already have, or upload the recording and we&apos;ll
                  transcribe it for you. Either way, the words already said on that call become a
                  structured SOP.
                </p>
              </div>

              <div className={styles.platformCard}>
                <p className={styles.platformLabel}>Where to find the transcript or recording</p>
                <div className={styles.platformRow}>
                  <span className={styles.platformName}>Zoom</span>
                  <span className={styles.platformWhere}>Zoom web portal (cloud recordings) or your local Documents/Zoom folder</span>
                </div>
                <div className={styles.platformRow}>
                  <span className={styles.platformName}>Teams</span>
                  <span className={styles.platformWhere}>OneDrive/SharePoint, via the meeting chat&apos;s three-dot menu</span>
                </div>
                <div className={styles.platformRow}>
                  <span className={styles.platformName}>Google Meet</span>
                  <span className={styles.platformWhere}>The organizer&apos;s Google Drive &quot;Meet Recordings&quot; folder</span>
                </div>
                <div className={styles.platformRow}>
                  <span className={styles.platformName}>Loom</span>
                  <span className={styles.platformWhere}>Auto-generated transcript, copyable from the video page</span>
                </div>
              </div>
            </div>

            {/* ── How it works ────────────────────────────────────────────── */}
            <div className={styles.howItWorks}>
              <p className={styles.sectionLabel}>How it works</p>
              <div className={styles.stepsRow}>
                <div className={styles.stepCard}>
                  <span className={styles.stepNum}>1</span>
                  <p className={styles.stepTitle}>Paste or upload</p>
                  <p className={styles.stepBody}>
                    Paste a transcript you already have, or upload the video and we&apos;ll
                    transcribe it.
                  </p>
                </div>
                <div className={styles.stepCard}>
                  <span className={styles.stepNum}>2</span>
                  <p className={styles.stepTitle}>One generation pass over the transcript</p>
                  <p className={styles.stepBody}>
                    Speaker labels, crosstalk, and timestamps are read past automatically to
                    find the actual sequence of steps, roles, and hand-offs described.
                  </p>
                </div>
                <div className={styles.stepCard}>
                  <span className={styles.stepNum}>3</span>
                  <p className={styles.stepTitle}>Review before it&apos;s saved</p>
                  <p className={styles.stepBody}>
                    Land in the same editor every input uses. Fix wording, reorder steps,
                    assign roles, then save. The uploaded recording is deleted right after
                    transcription, it&apos;s never kept.
                  </p>
                </div>
              </div>
            </div>

            {/* ── Actual form ─────────────────────────────────────────────── */}
            <p className={styles.formSectionLabel}>Get started</p>
            {flow.saveError && <p className={pageStyles.saveError}>{flow.saveError}</p>}
            <div className={pageStyles.panel}>
              <div className={pageStyles.panelContent}>
                <MeetingSopForm onDraftReady={flow.handleDraftReady} />
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
