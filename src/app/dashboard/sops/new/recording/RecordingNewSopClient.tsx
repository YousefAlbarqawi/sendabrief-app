"use client";

import { useCallback, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import ScreenRecordingImportForm from "@/features/sop-generator/components/ScreenRecordingImportForm";
import SopDraftEditor from "@/features/sop-generator/components/SopDraftEditor";
import RecordingDetailsModal from "@/features/sop-generator/components/RecordingDetailsModal";
import ConflictModal from "@/features/conflict-resolution/components/ConflictModal";
import { useSopDraftFlow } from "@/features/sop-generator/hooks/useSopDraftFlow";
import { getRecordingSession } from "@/app/actions/list-recording-sessions";
import { deleteRecordingSession } from "@/app/actions/delete-recording-session";
import { markLastStepAsEnd } from "@/features/sop-generator/lib/mark-last-step-as-end";
import { getPlanLimits } from "@/lib/plan-gates";
import type { PlanTier } from "@/types/supabase";
import pageStyles from "../new-sop.module.css";
import styles from "./explainer.module.css";
import NewSopBackLink from "@/features/sop-generator/components/NewSopBackLink";

const MECHANICS: Array<{ icon: JSX.Element; title: string; body: string }> = [
  {
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M9 9V4.5a2.5 2.5 0 0 1 5 0V9" /><path d="M4.5 12.5h15" /><rect x="4" y="12.5" width="16" height="8" rx="1.5" />
      </svg>
    ),
    title: "One click, one step, no debounce",
    body: "Every click on the page you're working in generates a numbered step in real time. No merging, no skipping, no lag between clicking and seeing the step appear.",
  },
  {
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M23 7l-7 5 7 5V7z" /><rect x="1" y="5" width="15" height="14" rx="2" />
      </svg>
    ),
    title: "No video, ever",
    body: "There's no screen recording running in the background and nothing to scrub through later. Just a cropped, annotated screenshot at the exact moment of each click.",
  },
  {
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /><line x1="12" y1="8" x2="12" y2="13" /><line x1="12" y1="16" x2="12.01" y2="16" />
      </svg>
    ),
    title: "Visible PII is auto-blurred, always",
    body: "Emails, phone numbers, SSNs, and card numbers visible on screen are blurred before the screenshot ever leaves your browser. Always on, with no setting to turn it off.",
  },
  {
    icon: (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="23" />
      </svg>
    ),
    title: "Narrate while you click",
    body: "Turn on voice narration before you start, and your speech is transcribed live and attached to whichever step you just clicked through, not dumped as one blob at the end.",
  },
];

interface RecordingNewSopClientProps {
  plan: PlanTier;
}

export default function RecordingNewSopClient({ plan }: RecordingNewSopClientProps): JSX.Element {
  const flow = useSopDraftFlow({ method: "record" });
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("sessionId");

  const [isImportingSession, setIsImportingSession] = useState(false);
  const [importSessionError, setImportSessionError] = useState<string | null>(null);
  // The extension opens this page with ?sessionId=... right after "Finish"
  // uploads a recording. Cancelling the naming prompt below shouldn't leave
  // the modal reappearing every render while the param is still in the URL.
  const [dismissedSessionId, setDismissedSessionId] = useState<string | null>(null);

  const showRecordingDetailsModal =
    Boolean(sessionId) && sessionId !== dismissedSessionId && !flow.draft;

  const handleConfirmRecordingDetails = useCallback(
    async (title: string, description: string) => {
      if (!sessionId) return;
      setIsImportingSession(true);
      setImportSessionError(null);
      const result = await getRecordingSession(sessionId);
      setIsImportingSession(false);
      if (result.error || !result.steps || result.steps.length === 0) {
        setImportSessionError(result.error ?? "Failed to import this recording session.");
        return;
      }
      flow.handleDraftReady({
        title,
        trigger: null,
        steps: markLastStepAsEnd(result.steps),
        roles: [],
        notes: description || null,
        definitions: [],
        inputType: "screen_recording",
        rawContent: "",
      });
    },
    [sessionId, flow.handleDraftReady]
  );

  const handleCancelRecordingDetails = useCallback(() => {
    // Naming was never confirmed, so this session shouldn't be left behind
    // as an orphaned row the user can only find (and delete) from the
    // extension's "Saved recordings" list.
    if (sessionId) {
      setDismissedSessionId(sessionId);
      void deleteRecordingSession(sessionId);
    }
    router.replace("/dashboard/sops/new/recording");
  }, [sessionId, router]);

  const handleStartOverRecording = useCallback(() => {
    if (sessionId) {
      setDismissedSessionId(sessionId);
      void deleteRecordingSession(sessionId);
    }
    flow.handleStartOver();
    router.replace("/dashboard/sops/new/recording");
  }, [sessionId, flow.handleStartOver, router]);

  return (
    <>
      {showRecordingDetailsModal && sessionId && (
        <RecordingDetailsModal
          sessionId={sessionId}
          isImporting={isImportingSession}
          importError={importSessionError}
          onConfirm={handleConfirmRecordingDetails}
          onCancel={handleCancelRecordingDetails}
        />
      )}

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
                onStartOver={handleStartOverRecording}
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
                <span className={styles.eyebrow}>Screen recording</span>
                <h1 className={styles.heroTitle}>
                  Click through the workflow once. The SOP writes itself.
                </h1>
                <p className={styles.heroBody}>
                  Install the free Sendabrief extension from the Chrome Web Store, hit record, and just do the
                  task the way you normally would. Every click becomes a numbered,
                  screenshotted step, automatically, in real time, with no video and no
                  editing required afterward.
                </p>
              </div>

              <div className={styles.mockExample} aria-hidden="true">
                <div className={styles.mockExampleHeader}>What a captured step looks like</div>
                <div className={styles.mockStep}>
                  <span className={styles.mockStepNum}>3</span>
                  <div className={styles.mockStepBody}>
                    <p className={styles.mockStepText}>
                      Click the dropdown menu next to &quot;My Tasks&quot;
                    </p>
                    <div className={styles.mockScreenshot}>
                      <div className={styles.mockScreenshotUiRow} />
                      <div className={styles.mockScreenshotUiRow} />
                      <div className={styles.mockHighlight} />
                      <div className={styles.mockBadge}>3</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* ── Mechanics ────────────────────────────────────────────────── */}
            <div className={styles.mechanics}>
              <p className={styles.sectionLabel}>How it actually works</p>
              <div className={styles.mechanicsGrid}>
                {MECHANICS.map((m) => (
                  <div key={m.title} className={styles.mechanicCard}>
                    <span className={styles.mechanicIcon}>{m.icon}</span>
                    <div>
                      <p className={styles.mechanicTitle}>{m.title}</p>
                      <p className={styles.mechanicBody}>{m.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* ── Actual setup + session list ─────────────────────────────── */}
            <p className={styles.formSectionLabel}>Set up and import</p>
            {flow.saveError && <p className={pageStyles.saveError}>{flow.saveError}</p>}
            <div className={pageStyles.panel}>
              <div className={pageStyles.panelContent}>
                <ScreenRecordingImportForm />
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
