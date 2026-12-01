"use client";

/**
 * Step 3 of onboarding: the real generator, hosted inside the flow.
 *
 * Every input renders here, in the same card as the two questions before it,
 * and none of them navigate away. The previous design handed off to
 * `/dashboard/sops/new/*`, which meant a different page, a different visual
 * language, and, for four of the five inputs, the full marketing explainer
 * ("Click through the workflow once. The SOP writes itself.") pitched at
 * someone who had already chosen that input two clicks earlier. Selling a
 * feature after the purchase is noise, and it pushed the actual input below
 * the fold at the exact moment the flow was asking them to use it.
 *
 * What is reused, deliberately:
 *   - The real form components. Onboarding still owns no private copy of any
 *     generator, so it cannot drift from the product.
 *   - `useSopDraftFlow`, which owns save, duplicate detection, the activation
 *     event, and `completeOnboarding`. Five copies of an activation event
 *     drift, and a drifted activation number is worse than none.
 *
 * What is not reused: the explainer sections. Those exist to sell the input to
 * someone still choosing between five of them, which is not the person here.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import ConflictModal from "@/features/conflict-resolution/components/ConflictModal";
import RecordingDetailsModal from "@/features/sop-generator/components/RecordingDetailsModal";
import { useSopDraftFlow } from "@/features/sop-generator/hooks/useSopDraftFlow";
import { getRecordingSession } from "@/app/actions/list-recording-sessions";
import { deleteRecordingSession } from "@/app/actions/delete-recording-session";
import { streamTemplateSop } from "@/lib/sop-stream-client";
import type { SopGenerationProgress } from "@/lib/sop-stream";
import { StreamingSopPreview } from "@/features/sop-generator/components/StreamingSopPreview";
import { markLastStepAsEnd } from "@/features/sop-generator/lib/mark-last-step-as-end";
import type { TeamListRow } from "@/app/actions/get-teams";
import type { PlanTier } from "@/types/supabase";
import type { SopDraft } from "@/features/sop-generator/types";
import type { TryMethod } from "@/lib/analytics";
import styles from "./input-step.module.css";

/** The five real inputs, named as the analytics layer names them so the
 *  activation breakdown and this component can never disagree. */
export type OnboardingMethod = TryMethod;

// Every form here is heavy in its own way: the document queue carries an
// upload pipeline, the meeting form carries two, the manual form pulls in the
// rich-text editor. Loading five of them to render one would make the first
// question slower for the sake of a screen most people reach later, if at all.
const Placeholder = (): JSX.Element => (
  <div className={styles.formSkeleton} role="status">
    <span className={styles.srOnly}>Loading</span>
  </div>
);

const TextSopForm = dynamic(() => import("@/features/sop-generator/components/TextSopForm"), {
  ssr: false,
  loading: Placeholder,
});
const DocumentUploadForm = dynamic(
  () => import("@/features/sop-generator/components/DocumentUploadForm"),
  { ssr: false, loading: Placeholder }
);
const MeetingSopForm = dynamic(() => import("@/features/sop-generator/components/MeetingSopForm"), {
  ssr: false,
  loading: Placeholder,
});
const ManualSopForm = dynamic(() => import("@/features/sop-generator/components/ManualSopForm"), {
  ssr: false,
  loading: Placeholder,
});
const ScreenRecordingImportForm = dynamic(
  () => import("@/features/sop-generator/components/ScreenRecordingImportForm"),
  { ssr: false, loading: Placeholder }
);
/**
 * Taller than the form placeholder on purpose. When the preview unmounts and
 * this stands in its place, a 12rem box collapses the document to a fraction
 * of its height, and the browser clamps the scroll position to the new
 * maximum: the reader is thrown to the top of the page a frame before the
 * editor appears. Keeping the slot roughly editor-sized removes the clamp.
 */
const EditorPlaceholder = (): JSX.Element => (
  <div className={styles.editorSkeleton} role="status">
    <span className={styles.srOnly}>Loading</span>
  </div>
);

const SopDraftEditor = dynamic(
  () => import("@/features/sop-generator/components/SopDraftEditor"),
  { ssr: false, loading: EditorPlaceholder }
);

interface MethodCopy {
  heading: string;
  sub: string;
  /** What to actually feed this input, as opposed to `sub`, which says what
   *  happens after. Same job as METHOD_HINTS on /try, kept in this map rather
   *  than shared with it because the reader differs: someone here has already
   *  signed up and picked the input. Omitted where the form already carries
   *  its own hint. */
  hint?: string;
}

/**
 * One head per input. Short on purpose: it confirms which input they landed
 * in and says what happens next, and then gets out of the way. The pitch for
 * each input lives on `/dashboard/sops/new`, where the choice is still open.
 *
 * The heading carries the identification on its own. There was a badge above
 * it naming the input a second time, which said nothing the heading and the
 * form under it did not already say, and next to the back control it read as
 * a second, unpressable button.
 */
const COPY: Record<OnboardingMethod, MethodCopy> = {
  describe: {
    heading: "Writing your SOP",
    // No hint: TextSopForm renders one against its own textarea.
    sub: "This takes a few seconds. You get a full draft with steps, roles, and a trigger, and you can change any of it before it is saved.",
  },
  document: {
    heading: "Upload the document",
    sub: "Drop in the PDF, Word doc, or deck you already have. Headings become sections, bullets become steps, and you get a full draft to edit before anything is saved.",
    hint: "A file that already describes the process works best, like a training deck, a checklist, or an old written procedure.",
  },
  meeting: {
    heading: "Paste the transcript",
    sub: "Paste the transcript from the call where someone walked this through, or upload the recording and we will transcribe it. You get a full draft to edit before anything is saved.",
    hint: "A call where someone walks the process through start to finish works best. Rough, unedited transcripts are fine.",
  },
  manual: {
    heading: "Write it yourself",
    sub: "Name the procedure and the editor opens with your first step ready. No AI drafting, and nothing reaches your library until you save it.",
    hint: "Start with the title and what kicks the process off, then write each step yourself. Every word is yours, no AI.",
  },
  record: {
    heading: "Record your screen",
    sub: "Install the extension from the Chrome Web Store, then click through the workflow once the way you normally would. Every click becomes a numbered, screenshotted step. Finishing in the extension opens your recording for review.",
    hint: "Record the process once at your normal pace, narrating out loud as you go. No video is captured, only clicks and screenshots.",
  },
};

/** Stable per method, so aria-describedby can point at it. */
function hintId(method: OnboardingMethod): string {
  return `onboarding-hint-${method}`;
}

interface OnboardingInputStepProps {
  method: OnboardingMethod;
  plan: PlanTier;
  teams: TeamListRow[];
  /** The process they named on step 2, carried forward. Shown back to them so
   *  the answer they gave does not evaporate at the moment it pays off, and
   *  used to pre-fill wherever a title field exists. */
  processLabel: string | null;
  /** `describe` only: the generated prompt, and whether to start without a
   *  second click. */
  initialPrompt?: string;
  department?: string;
  autoStart?: boolean;
  /** `describe` only: the slug of the suggested process they tapped. Set when
   *  the suggestion came from the template library rather than being typed,
   *  in which case the procedure is assembled from the stored template
   *  instead of generated. See /api/sops/template. */
  templateSlug?: string | null;
  /** `record` only: a finished capture the extension sent back, to be named
   *  and imported here rather than on the standalone recording page. */
  recordingSessionId?: string | null;
  /** Back to the process question. Hidden once a draft is on screen, where
   *  the editor's own "Start over" is the correct control. */
  onBack: () => void;
  onSkip: () => void;
  busy: boolean;
  /** Widens the shell for the draft editor, which is a two-column workspace
   *  and not a 44rem question card. Owned by the parent because the shell is. */
  onDraftShown: (shown: boolean) => void;
}

export default function OnboardingInputStep({
  method,
  plan,
  teams,
  processLabel,
  initialPrompt,
  department,
  autoStart,
  templateSlug,
  recordingSessionId,
  onBack,
  onSkip,
  busy,
  onDraftShown,
}: OnboardingInputStepProps): JSX.Element {
  const router = useRouter();
  const flow = useSopDraftFlow({ isFirstSop: true, method });

  // Focus the heading on arrival and again when the draft replaces the form,
  // so a screen reader announces the new screen instead of leaving focus on a
  // button that no longer exists. Unlike the question screens, both moves here
  // are always the result of the user's own action (choosing an input, or a
  // generation they started finishing), never a page someone navigated to, so
  // there is no case where this steals focus on arrival.
  /**
   * Holds the slot's height across the swap from preview to editor.
   *
   * The editor is a dynamic import, so for a frame or two the slot contains
   * its loading placeholder instead of either document. The page collapses to
   * a fraction of its height, the browser clamps the scroll position to the
   * new maximum, and the reader is thrown to the top just as the last step
   * lands. Measuring the preview on its way out and holding that height until
   * the editor is up removes the collapse, and with it the jump.
   *
   * `next/dynamic` in the app router exposes no `preload()`, so warming the
   * chunk in advance is not available as a fix.
   */
  const slotRef = useRef<HTMLDivElement>(null);
  const [swapMinHeight, setSwapMinHeight] = useState<number | null>(null);

  useEffect(() => {
    if (swapMinHeight === null) return;
    // Released once the editor has had time to mount and set its own height.
    // A min-height is a floor, so an editor taller than the preview is
    // unaffected either way.
    const id = setTimeout(() => setSwapMinHeight(null), 1500);
    return () => clearTimeout(id);
  }, [swapMinHeight]);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const hasDraft = !!flow.draft;
  useEffect(() => {
    // preventScroll once a draft is up: focus still moves, so a screen reader
    // announces the new screen, but the viewport stays where the reader left
    // it. Without it, focusing this heading scrolled the page back to the top
    // the instant the last step landed.
    headingRef.current?.focus({ preventScroll: hasDraft });
  }, [hasDraft]);

  /**
   * Auto-start is a one-shot, and it has to be tracked here rather than in
   * the form.
   *
   * A draft replaces the form entirely (see the render below), so the form
   * unmounts, and its own "fire once" ref goes with it. Coming back from a
   * draft therefore remounted a form that still had `autoStart` and the
   * handoff prompt, and it immediately generated the same SOP again: "Start
   * over" spent a second model call and landed the user back where they
   * started. Producing a draft spends the auto-start for the rest of the
   * flow, whatever happens to it afterwards.
   */
  const [autoStartSpent, setAutoStartSpent] = useState(false);

  /** Partial procedure while a pre-built process is being laid out. */
  const [templateProgress, setTemplateProgress] = useState<SopGenerationProgress | null>(null);
  // Seeded rather than set in the effect below: the effect runs after the
  // first paint, so starting at false flashed the input form for the length of
  // one request before the preview replaced it.
  const [isBuildingTemplate, setIsBuildingTemplate] = useState(() => !!templateSlug);
  const [templateError, setTemplateError] = useState<string | null>(null);

  const handleDraftReady = useCallback(
    (draft: SopDraft) => {
      // Measured before the swap, while the preview is still on screen.
      const height = slotRef.current?.offsetHeight ?? 0;
      if (height > 0) setSwapMinHeight(height);
      setAutoStartSpent(true);
      onDraftShown(true);
      flow.handleDraftReady(draft);
    },
    [flow, onDraftShown]
  );

  /**
   * Lays out a suggested process from its pre-generated draft.
   *
   * Runs once, for the same reason auto-start does: the form and this preview
   * both unmount when a draft appears, so without the spent flag "Start over"
   * would rebuild the same procedure and put the user back where they were.
   * After that, Start over lands on the prefilled form, where generating from
   * the model is their choice to make.
   */
  const buildingTemplate = useRef(false);

  /**
   * Cancellation is tied to unmount, not to the effect re-running.
   *
   * This is what broke the first version: `handleDraftReady` closes over
   * `flow`, which is a fresh object on every render, so the effect's identity
   * changed constantly and React ran its cleanup after each one. With the
   * flag scoped to the effect body, the first arriving frame caused a
   * re-render, whose cleanup cancelled the very stream that produced it. Every
   * later frame was dropped and the draft never landed: the preview sat on
   * its placeholder rows forever.
   */
  const unmounted = useRef(false);
  useEffect(() => {
    // Re-armed on mount, not just set on unmount. React runs mount effects
    // twice in development, so a flag that is only ever set by the cleanup
    // latches true on the first teardown and stays there: the stream keeps
    // arriving and every frame is discarded as "unmounted".
    unmounted.current = false;
    return () => {
      unmounted.current = true;
    };
  }, []);

  /** Latest callbacks, read at call time so they are not effect inputs. */
  const onReady = useRef(handleDraftReady);
  onReady.current = handleDraftReady;
  const onShown = useRef(onDraftShown);
  onShown.current = onDraftShown;

  useEffect(() => {
    if (!templateSlug || autoStartSpent || buildingTemplate.current) return;
    buildingTemplate.current = true;

    setIsBuildingTemplate(true);
    onShown.current(true);
    void streamTemplateSop(templateSlug, department, (progress) => {
      if (!unmounted.current) setTemplateProgress(progress);
    }).then((result) => {
      if (unmounted.current) return;
      setIsBuildingTemplate(false);
      setTemplateProgress(null);
      if (result.draft) {
        onReady.current(result.draft);
        return;
      }
      // Falling through to the form beats a dead end: the prompt is already
      // in it, so generating for real is one click away.
      setAutoStartSpent(true);
      onShown.current(false);
      setTemplateError(
        "We couldn't open the ready-made version of that process. Generate it instead, or edit the description first."
      );
    });
  }, [templateSlug, department, autoStartSpent]);

  // ── Screen-recording import ─────────────────────────────────────────────
  // The extension finishes an upload and opens this page with ?sessionId=.
  // Same three moves the standalone recording page makes: name it, pull the
  // steps, mark the last one as the end. Kept here rather than shared with
  // that page because the surrounding chrome differs and the shared part is
  // three server-action calls, not a component.
  const [isImportingSession, setIsImportingSession] = useState(false);
  const [importSessionError, setImportSessionError] = useState<string | null>(null);
  // Cancelling the naming prompt must not leave the modal reappearing every
  // render while the id is still in the URL.
  const [dismissedSessionId, setDismissedSessionId] = useState<string | null>(null);

  const showRecordingDetailsModal =
    method === "record" &&
    !!recordingSessionId &&
    recordingSessionId !== dismissedSessionId &&
    !flow.draft;

  const handleConfirmRecordingDetails = useCallback(
    async (title: string, description: string) => {
      if (!recordingSessionId) return;
      setIsImportingSession(true);
      setImportSessionError(null);
      const result = await getRecordingSession(recordingSessionId);
      setIsImportingSession(false);
      if (result.error || !result.steps || result.steps.length === 0) {
        setImportSessionError(result.error ?? "Failed to import this recording session.");
        return;
      }
      onDraftShown(true);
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
    [recordingSessionId, flow, onDraftShown]
  );

  /** Naming was never confirmed, so the session should not be left behind as
   *  an orphaned row only findable from the extension's side panel. */
  const discardSession = useCallback(() => {
    if (!recordingSessionId) return;
    setDismissedSessionId(recordingSessionId);
    void deleteRecordingSession(recordingSessionId);
    // Drops ?sessionId= without a reload, so the flow keeps its state and a
    // refresh does not resurrect a modal for a session that no longer exists.
    router.replace("/dashboard/welcome");
  }, [recordingSessionId, router]);

  /**
   * "Start over" returns to the process question, not to this input.
   *
   * In the dashboard the editor's Start over means "clear this form and write
   * it again", because the person navigated to that one input deliberately.
   * In onboarding it is the only control on the screen once a draft is up
   * (Back is hidden then, deliberately), so it has to answer the question
   * someone actually has at that point: this draft is not what I wanted, let
   * me choose again. Dropping them back into "Describe it" answered a
   * narrower question and hid the suggested processes and the four other
   * inputs behind a Back link they had just been given a reason to distrust.
   */
  const handleStartOver = useCallback(() => {
    setAutoStartSpent(true);
    onDraftShown(false);
    if (method === "record") discardSession();
    flow.handleStartOver();
    onBack();
  }, [flow, onDraftShown, method, discardSession, onBack]);

  const copy = COPY[method];

  /**
   * A back control at the top of the card, for the four inputs someone reaches
   * by leaving the default path.
   *
   * Describe keeps only the footer link: it either generates immediately or
   * opens a short prefilled textarea, so the footer is on screen anyway. The
   * other four open a form that is tall by nature (an upload queue, a
   * transcript box, the manual editor, the extension explainer), which pushed
   * the only way back below the fold at the exact moment someone realises they
   * picked the wrong input. When this is shown the footer link is dropped, so
   * the screen never carries two Backs.
   */
  const showTopBack = method !== "describe";

  return (
    <>
      {showRecordingDetailsModal && recordingSessionId && (
        <RecordingDetailsModal
          sessionId={recordingSessionId}
          isImporting={isImportingSession}
          importError={importSessionError}
          onConfirm={handleConfirmRecordingDetails}
          onCancel={discardSession}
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

      <section className={styles.card}>
        {isBuildingTemplate ? (
          <>
            <h1 className={styles.heading} tabIndex={-1} ref={headingRef}>
              Building your first SOP
            </h1>
            <p className={styles.sub}>
              Steps, roles, timings and decision branches, laid out as they land.
              You can change all of it before anything is saved.
            </p>
            {/* Same slot the editor lands in, so the card does not resize when
                it takes over. The procedure is already written, so this is the
                model's own output being laid out rather than produced:
                "Adding step N", not "Writing step N". */}
            <div className={styles.editorSlot} ref={slotRef}>
              <StreamingSopPreview
                progress={templateProgress}
                label="Opening your process"
                inputType="text"
                verb="Adding"
              />
            </div>
          </>
        ) : flow.draft ? (
          <>
            <h1 className={styles.heading} tabIndex={-1} ref={headingRef}>
              Review your first SOP
            </h1>
            <p className={styles.sub}>
              Change anything: the wording, the order of the steps, who owns them. Nothing
              reaches your library until you save.
            </p>
            {flow.saveError && (
              <p className={styles.error} role="alert">
                {flow.saveError}
              </p>
            )}
            <div
              className={styles.editorSlot}
              style={swapMinHeight ? { minHeight: swapMinHeight } : undefined}
            >
              {/* Ticked by default here for the same reason as the dashboard
                  flows, and it matters more here than anywhere else: the SOP
                  written during onboarding is very often the only one a
                  workspace ever has, so it is the one that most needs to be
                  inside the review loop. Deliberately a pre-filled field
                  rather than an extra onboarding step or question, since the
                  single job of this screen is getting the first SOP saved. */}
              <SopDraftEditor
                draft={flow.draft}
                onStartOver={handleStartOver}
                onSave={flow.handleSave}
                isSaving={flow.isSaving}
                showReviewSchedule
                savingLabel={flow.isDetecting ? "Checking for duplicates…" : "Saving…"}
              />
            </div>
          </>
        ) : (
          <>
            {showTopBack && (
              <button
                type="button"
                className={styles.topBack}
                onClick={onBack}
                disabled={busy}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                Back
              </button>
            )}
            <h1 className={styles.heading} tabIndex={-1} ref={headingRef}>
              {copy.heading}
            </h1>
            <p className={styles.sub}>{copy.sub}</p>

            {/* The thread from step 2. Without it, someone who named "How we
                handle a refund over $500" and then chose Upload a document
                lands on a generic uploader with no trace of what they said
                they were writing. */}
            {processLabel && method !== "describe" && (
              <p className={styles.threadChip}>
                Writing: <strong>{processLabel}</strong>
              </p>
            )}

            {flow.saveError && (
              <p className={styles.error} role="alert">
                {flow.saveError}
              </p>
            )}

            {/* Absent for Describe, whose form carries its own hint wired to
                the textarea itself. Everywhere else the input is a child form
                owning its own fields, so the hint is described from the slot
                rather than wired to one field it may or may not render. */}
            {copy.hint && (
              <p id={hintId(method)} className={styles.inputHint}>
                {copy.hint}
              </p>
            )}

            <div
              className={styles.formSlot}
              role={copy.hint ? "group" : undefined}
              aria-describedby={copy.hint ? hintId(method) : undefined}
            >
              {method === "describe" && templateError && (
                <p className={styles.error} role="alert">
                  {templateError}
                </p>
              )}
              {method === "describe" && (
                <TextSopForm
                  onDraftReady={handleDraftReady}
                  onGeneratingChange={onDraftShown}
                  initialContent={initialPrompt}
                  department={department}
                  autoStart={autoStart && !autoStartSpent}
                />
              )}
              {method === "document" && (
                <DocumentUploadForm
                  onDraftReady={handleDraftReady}
                  onGeneratingChange={onDraftShown}
                  reviewMode="inline"
                  maxFiles={1}
                  maxFilesNotice="One document at a time here. Finish this SOP and you'll be able to upload a batch from your dashboard."
                />
              )}
              {method === "meeting" && (
                <MeetingSopForm
                  onDraftReady={handleDraftReady}
                  onGeneratingChange={onDraftShown}
                />
              )}
              {method === "manual" && (
                <ManualSopForm
                  onDraftReady={handleDraftReady}
                  teams={teams}
                  initialTitle={processLabel ?? undefined}
                />
              )}
              {method === "record" && <ScreenRecordingImportForm />}
            </div>

            <div className={styles.footer}>
              {!showTopBack && (
                <button type="button" className={styles.back} onClick={onBack} disabled={busy}>
                  Back
                </button>
              )}
              <button type="button" className={styles.skip} onClick={onSkip} disabled={busy}>
                Skip, take me to my library
              </button>
            </div>
          </>
        )}
      </section>
    </>
  );
}
