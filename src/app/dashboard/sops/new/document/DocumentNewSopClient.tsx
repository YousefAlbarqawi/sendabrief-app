"use client";

import DocumentUploadForm from "@/features/sop-generator/components/DocumentUploadForm";
import SopDraftEditor from "@/features/sop-generator/components/SopDraftEditor";
import ConflictModal from "@/features/conflict-resolution/components/ConflictModal";
import { useSopDraftFlow } from "@/features/sop-generator/hooks/useSopDraftFlow";
import { getPlanLimits } from "@/lib/plan-gates";
import type { PlanTier } from "@/types/supabase";
import pageStyles from "../new-sop.module.css";
import styles from "./explainer.module.css";
import NewSopBackLink from "@/features/sop-generator/components/NewSopBackLink";

function CheckIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function XIcon(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function ArrowRight(): JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  );
}

interface DocumentNewSopClientProps {
  plan: PlanTier;
}

export default function DocumentNewSopClient({ plan }: DocumentNewSopClientProps): JSX.Element {
  const flow = useSopDraftFlow({ method: "document" });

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
                  <span className={styles.eyebrow}>Document upload</span>
                </div>
                <h1 className={styles.heroTitle}>
                  Turn years of policy docs into SOPs your team will actually open
                </h1>
                <p className={styles.heroBody}>
                  That folder of old Word docs and PDFs nobody opens isn&apos;t useless. It&apos;s
                  unstructured. Upload it and the headings, bullet points, and tables you
                  already wrote become the sections and steps of a real, structured SOP. No
                  retyping, no manual reformatting.
                </p>
              </div>

              <div className={styles.compare}>
                <div className={`${styles.compareCol} ${styles.compareColBefore}`}>
                  <span className={styles.compareLabel}>A PDF in a shared drive</span>
                  <span className={styles.compareItem}><XIcon />Nobody remembers it exists</span>
                  <span className={styles.compareItem}><XIcon />Not searchable, not assignable</span>
                  <span className={styles.compareItem}><XIcon />Goes stale silently</span>
                </div>
                <div className={`${styles.compareCol} ${styles.compareColAfter}`}>
                  <span className={styles.compareLabel}>A Sendabrief SOP</span>
                  <span className={styles.compareItem}><CheckIcon />Structured steps, searchable library</span>
                  <span className={styles.compareItem}><CheckIcon />Headings and lists preserved, not flattened</span>
                  <span className={styles.compareItem}><CheckIcon />Editable, versioned, shareable</span>
                </div>
              </div>
            </div>

            {/* ── How it works ────────────────────────────────────────────── */}
            <div className={styles.howItWorks}>
              <p className={styles.sectionLabel}>How it works</p>
              <div className={styles.stepsRow}>
                <div className={styles.stepCard}>
                  <span className={styles.stepNum}>1</span>
                  <p className={styles.stepTitle}>Upload your files</p>
                  <p className={styles.stepBody}>
                    Drop in a PDF, Word doc, or PowerPoint, or several at once. Each file
                    becomes its own separate SOP, so a batch of 10 produces 10 drafts, not
                    one merged document.
                  </p>
                </div>
                <div className={styles.stepCard}>
                  <span className={styles.stepNum}>2</span>
                  <p className={styles.stepTitle}>Structure is preserved, not flattened</p>
                  <p className={styles.stepBody}>
                    Headings become sections, numbered and bulleted lists become steps,
                    tables carry over. If a document has no clear structure at all, we fall
                    back to reading it like a transcript and inferring the steps.
                  </p>
                </div>
                <div className={styles.stepCard}>
                  <span className={styles.stepNum}>3</span>
                  <p className={styles.stepTitle}>Review before it&apos;s saved</p>
                  <p className={styles.stepBody}>
                    Nothing publishes automatically. You land in the same editor every input
                    uses (reorder steps, fix wording, assign roles) before it enters your
                    library.
                  </p>
                </div>
              </div>
            </div>

            <div className={styles.mapTable}>
              <div className={styles.mapRow}>
                <span className={styles.mapSource}>Document heading</span>
                <ArrowRight />
                <span className={styles.mapDest}>SOP section</span>
              </div>
              <div className={styles.mapRow}>
                <span className={styles.mapSource}>Numbered / bulleted list</span>
                <ArrowRight />
                <span className={styles.mapDest}>Numbered steps</span>
              </div>
              <div className={styles.mapRow}>
                <span className={styles.mapSource}>Embedded image or diagram</span>
                <ArrowRight />
                <span className={styles.mapDest}>Added as an attachment you place manually</span>
              </div>
              <div className={styles.mapRow}>
                <span className={styles.mapSource}>Table</span>
                <ArrowRight />
                <span className={styles.mapDest}>Preserved inline</span>
              </div>
            </div>

            {/* ── Actual form ─────────────────────────────────────────────── */}
            <p className={styles.formSectionLabel}>Upload your document</p>
            {flow.saveError && <p className={pageStyles.saveError}>{flow.saveError}</p>}
            <div className={pageStyles.panel}>
              <div className={pageStyles.panelContent}>
                <DocumentUploadForm onDraftReady={flow.handleDraftReady} />
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
