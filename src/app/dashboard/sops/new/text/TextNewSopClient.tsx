"use client";

import TextSopForm from "@/features/sop-generator/components/TextSopForm";
import SopDraftEditor from "@/features/sop-generator/components/SopDraftEditor";
import ConflictModal from "@/features/conflict-resolution/components/ConflictModal";
import { useSopDraftFlow } from "@/features/sop-generator/hooks/useSopDraftFlow";
import type { PlanTier } from "@/types/supabase";
import pageStyles from "../new-sop.module.css";
import styles from "./explainer.module.css";
import NewSopBackLink from "@/features/sop-generator/components/NewSopBackLink";

interface TextNewSopClientProps {
  plan: PlanTier;
  /** Handover from onboarding: the process they picked, the function they
   *  run, and whether to start generating without a second click. */
  initialContent?: string;
  department?: string;
  autoStart?: boolean;
  fromOnboarding?: boolean;
}

export default function TextNewSopClient({
  plan,
  initialContent,
  department,
  autoStart,
  fromOnboarding = false,
}: TextNewSopClientProps): JSX.Element {
  const flow = useSopDraftFlow({ isFirstSop: fromOnboarding, method: "describe" });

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
              />
            </div>
          </>
        ) : (
          <>
            {/* The explainer sells the input to someone deciding whether to use
                it. Arriving from onboarding, that decision is already made and
                a generation is already running, so pitching the feature over
                the top of its own spinner is noise at the exact moment they
                are waiting for a result. */}
            {fromOnboarding ? (
              <div className={styles.handoffHead}>
                <h1 className={pageStyles.heading}>Writing your SOP</h1>
                <p className={pageStyles.subheading}>
                  This takes a few seconds. You get a full draft with steps, roles, and a
                  trigger, and you can change any of it before it is saved.
                </p>
              </div>
            ) : (
              <>
            {/* ── Hero ────────────────────────────────────────────────────── */}
            <div className={styles.hero}>
              <div>
                <div className={styles.eyebrowRow}>
                  <span className={styles.eyebrow}>Describe it</span>
                </div>
                <h1 className={styles.heroTitle}>
                  Explain the process the way you would to a new hire, and get it back
                  structured
                </h1>
                <p className={styles.heroBody}>
                  Walk through it in plain English: what starts it, who does what, which
                  tools they do it in, and what happens at the edges. Type it, paste the
                  rough notes you already have, or hit the mic and talk it through. The
                  specifics you give are carried into the steps rather than generalised
                  away.
                </p>
              </div>

              <div className={styles.compare}>
                <div className={`${styles.compareCol} ${styles.compareColBefore}`}>
                  <span className={styles.compareLabel}>What to tell it</span>
                  <span className={styles.compareItem}>What kicks the process off, and who picks it up</span>
                  <span className={styles.compareItem}>The tools each person works in, named</span>
                  <span className={styles.compareItem}>The approvals, the handoffs, and the exceptions</span>
                </div>
                <div className={`${styles.compareCol} ${styles.compareColAfter}`}>
                  <span className={styles.compareLabel}>What you get</span>
                  <span className={styles.compareItem}>A full structured draft, first try</span>
                  <span className={styles.compareItem}>No clarifying questions, no follow-up prompt needed</span>
                </div>
              </div>
            </div>

            {/* ── How it works ────────────────────────────────────────────── */}
            <div className={styles.howItWorks}>
              <p className={styles.sectionLabel}>How it works</p>
              <div className={styles.stepsRow}>
                <div className={styles.stepCard}>
                  <span className={styles.stepNum}>1</span>
                  <p className={styles.stepTitle}>Describe it in full, however you like</p>
                  <p className={styles.stepBody}>
                    A paragraph or a page, punctuated or not. Name the people, the tools,
                    and the exceptions and none of it has to be invented for you. Or hit
                    the mic: it&apos;s live in-app recording, transcribed straight into the
                    same box, no file upload needed.
                  </p>
                </div>
                <div className={styles.stepCard}>
                  <span className={styles.stepNum}>2</span>
                  <p className={styles.stepTitle}>One generation pass, always structured</p>
                  <p className={styles.stepBody}>
                    Every request is instructed to return a full SOP shape (title, trigger,
                    steps, roles, notes), regardless of how little you gave it or how you gave
                    it. It never comes back as a plain restated list.
                  </p>
                </div>
                <div className={styles.stepCard}>
                  <span className={styles.stepNum}>3</span>
                  <p className={styles.stepTitle}>Review before it&apos;s saved</p>
                  <p className={styles.stepBody}>
                    Land in the same editor every input uses. Fix wording, reorder steps,
                    assign roles, then save.
                  </p>
                </div>
              </div>
            </div>

              </>
            )}

            {/* ── Actual form ─────────────────────────────────────────────── */}
            {!fromOnboarding && <p className={styles.formSectionLabel}>Get started</p>}
            {flow.saveError && <p className={pageStyles.saveError}>{flow.saveError}</p>}
            <div className={pageStyles.panel}>
              <div className={pageStyles.panelContent}>
                <TextSopForm
                  onDraftReady={flow.handleDraftReady}
                  initialContent={initialContent}
                  department={department}
                  autoStart={autoStart}
                />
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
