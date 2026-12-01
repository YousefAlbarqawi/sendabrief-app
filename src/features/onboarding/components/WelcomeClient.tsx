"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ArrowRight, FileText, Video, PenLine, Mic } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  saveOnboardingRole,
  saveOnboardingProcess,
  skipOnboardingFlow,
} from "@/app/actions/onboarding";
import {
  trackOnboardingStarted,
  trackOnboardingStepViewed,
  trackOnboardingStepCompleted,
  trackOnboardingStepSkipped,
  trackOnboardingMethodChosen,
  trackOnboardingResumed,
} from "@/lib/analytics";
import { ROLE_META, promptForSuggestion } from "@/features/onboarding/roles-meta";
import type { OnboardingRole, ProcessSuggestion } from "@/features/onboarding/roles-meta";
import OnboardingInputStep from "./OnboardingInputStep";
import type { OnboardingMethod } from "./OnboardingInputStep";
import type { TeamListRow } from "@/app/actions/get-teams";
import type { PlanTier } from "@/types/supabase";
import styles from "./welcome.module.css";

interface WelcomeClientProps {
  firstName: string;
  variant: "cold" | "claim";
  claimedSopId: string | null;
  claimedSopTitle: string | null;
  initialRole: OnboardingRole | null;
  suggestionsByRole: Record<OnboardingRole | "fallback", ProcessSuggestion[]>;
  departmentByRole: Record<OnboardingRole, string | null>;
  resuming: boolean;
  /** Needed by the third step, which hosts the real generator: the conflict
   *  modal is plan-aware, and the manual intake offers a team picker. */
  plan: PlanTier;
  teams: TeamListRow[];
  /** A finished screen recording the extension sent here. Its presence means
   *  the two questions are already behind them in intent, whatever the stored
   *  answers say: they went off, recorded a workflow, and came back with it. */
  recordingSessionId: string | null;
}

type Step = "role" | "process" | "input";

/**
 * Longest custom process description accepted.
 *
 * Raised from 300 when the field started asking for the tools, who does what,
 * and the gotchas: a cap that stops someone mid-answer to a question the
 * placeholder just asked is the interface arguing with itself. It is set high
 * enough that nobody describing one process reaches it, and exists only so a
 * pasted document cannot be pushed through this field. The generation route
 * does not cap `content`, so nothing here is truncated on the way to the
 * model. The saved label is a separate, deliberately short thing: the server
 * action clamps it to 120 characters for the resume card and the stall email.
 */
const MAX_CUSTOM = 5000;

/**
 * The two questions, and the handover into the real generator.
 *
 * Design constraints this component is built around:
 *
 *  - Two questions, because a third that changed nothing would be a progress
 *    bar wearing a costume.
 *  - Every screen is skippable, and skipping keeps whatever was already
 *    answered. Someone who names their function and then leaves still gets a
 *    personalised library.
 *  - Every input runs on this page, in the same card, at the same URL. The
 *    forms themselves are the real ones, mounted from
 *    `features/sop-generator`, so onboarding still owns no private copy of any
 *    generator and cannot drift from the product. What it does not mount is
 *    the explainer each input page wraps around itself, which exists to sell
 *    that input to someone still choosing between five, and is noise to
 *    someone who chose one click ago.
 */
export default function WelcomeClient({
  firstName,
  variant,
  claimedSopId,
  claimedSopTitle,
  initialRole,
  suggestionsByRole,
  departmentByRole,
  resuming,
  plan,
  teams,
  recordingSessionId,
}: WelcomeClientProps): JSX.Element {
  const router = useRouter();

  // A recording in hand outranks both questions. Asking someone which process
  // they would like to document, while the recording of them documenting one
  // sits unimported, is the flow refusing to notice what already happened.
  const [step, setStep] = useState<Step>(
    recordingSessionId ? "input" : initialRole ? "process" : "role"
  );
  const [role, setRole] = useState<OnboardingRole | null>(initialRole);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ── Step 3 state ────────────────────────────────────────────────────────
  const [method, setMethod] = useState<OnboardingMethod | null>(
    recordingSessionId ? "record" : null
  );
  /** Only `describe` carries a payload: the generated prompt, and permission
   *  to start without a second click. */
  const [handoffPrompt, setHandoffPrompt] = useState<string | null>(null);
  /**
   * Set when they tapped one of the suggested processes rather than typing
   * their own. Those five are answered from a pre-generated draft instead of
   * a model call: same procedure, no wait, no tokens. See
   * src/lib/onboarding-drafts.ts.
   */
  const [templateSlug, setTemplateSlug] = useState<string | null>(null);
  /** The draft editor is a workspace, not a question card, so the shell grows
   *  for it. Lifted here because the shell lives here. */
  const [draftShown, setDraftShown] = useState(false);

  const suggestions = role ? suggestionsByRole[role] : suggestionsByRole.fallback;
  const department = role ? departmentByRole[role] : null;

  // Focus moves to the new heading on step change so a screen reader
  // announces the new question instead of leaving focus on a button that no
  // longer exists.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    trackOnboardingStarted(variant);
    if (resuming) {
      trackOnboardingResumed(initialRole ? "process" : "role", "later");
    }
  }, [variant, resuming, initialRole]);

  // Focus moves to the new heading only when the user's own action changed
  // the step, so a screen reader announces the new question. It must not fire
  // on arrival: focusing a heading on a page someone navigated to normally
  // draws a focus ring that reads as a rendering fault, and the page title
  // has already announced the page.
  //
  // Driven by a flag set in the handlers rather than by "is this the first
  // render", because StrictMode invokes effects twice in development and a
  // first-render guard gets consumed by the first pass.
  const wantsFocus = useRef(false);
  useEffect(() => {
    trackOnboardingStepViewed(step);
    if (!wantsFocus.current) return;
    wantsFocus.current = false;
    headingRef.current?.focus();
  }, [step]);

  /**
   * Brings the primary button into view after a suggestion is tapped.
   *
   * With five cards plus the custom field, "Write this SOP" sits below the
   * fold on a laptop, so choosing a process appeared to do nothing: the card
   * ticked and the thing that acts on it was off screen. Scrolling on the
   * selection connects the two.
   *
   * Only on a tap, never while typing a custom process: moving the page under
   * someone mid-sentence is worse than the problem it solves. And only when
   * the button is actually out of view, so a tap on a tall screen where
   * everything already fits does not produce a pointless jolt.
   */
  /**
   * Grows the custom-process field with its content.
   *
   * Height is set from `scrollHeight` after the value lands rather than from a
   * character count, so it is correct at any width and any wrap point. The
   * reset to `auto` first is what lets it shrink again: without it
   * `scrollHeight` can only ever report the height the element already has,
   * and the field would ratchet upwards as text is deleted.
   *
   * Driven from an effect on `custom` rather than from the change handler,
   * because the value is also cleared from elsewhere (tapping a suggestion),
   * and measuring in the handler reads the DOM one render too early.
   */
  const customRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = customRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [custom]);

  const actionsRef = useRef<HTMLDivElement>(null);
  const revealAction = useCallback(() => {
    // Next frame, so the button has re-rendered enabled before it is measured.
    requestAnimationFrame(() => {
      const el = actionsRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const fullyVisible = rect.top >= 0 && rect.bottom <= window.innerHeight;
      if (fullyVisible) return;

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
    });
  }, []);

  const handleRole = useCallback(
    async (picked: OnboardingRole) => {
      setRole(picked);
      setError(null);
      trackOnboardingStepCompleted("role", picked);
      wantsFocus.current = true;
      setStep("process");
      // Deliberately not awaited before advancing. The answer changes the
      // next screen, which is already computed on the client, so blocking the
      // transition on a database round trip would add latency for nothing. A
      // failed write costs the personalisation, not the flow.
      void saveOnboardingRole(picked);
    },
    []
  );

  const handleSkip = useCallback(
    async (from: Step) => {
      trackOnboardingStepSkipped(from);
      setBusy(true);
      await skipOnboardingFlow();
      router.push("/dashboard");
    },
    [router]
  );

  const chosenTitle = selectedTitle(suggestions, selectedId);
  /**
   * What they called the process, in their words. Saved for the resume card
   * and the stall email, and carried into the input step.
   *
   * Clamped to the same 120 characters the server action clamps to, because
   * the field it comes from now invites a paragraph. The full text still
   * reaches the model as the prompt; this is the short name, and it is shown
   * back on screen ("Writing: …") and pre-filled as a title, neither of which
   * survives a paragraph.
   */
  const processLabel = shortLabel(custom) || chosenTitle || null;

  /**
   * Opens a non-text input in place.
   *
   * No navigation, so there is no `?onboarding=1` to set and no second page
   * to keep the dashboard chrome off: the flow never leaves `/dashboard/
   * welcome`, which is already a focused route. The label is saved but not
   * awaited, because it changes a reminder email later, not this screen.
   */
  const handleAltMethod = useCallback(
    (picked: OnboardingMethod) => {
      trackOnboardingMethodChosen(picked);
      trackOnboardingStepCompleted("process", custom.trim() ? "custom" : "suggested");
      void saveOnboardingProcess(processLabel ?? "");
      setHandoffPrompt(null);
      setTemplateSlug(null);
      setMethod(picked);
      wantsFocus.current = false;
      setStep("input");
      window.scrollTo({ top: 0, behavior: "auto" });
    },
    [custom, processLabel]
  );

  const promptText = custom.trim()
    ? custom.trim()
    : selectedId
    ? promptForSelected(suggestions, selectedId)
    : "";
  const canGenerate = promptText.length >= 10;

  /**
   * The primary path: generate from the process they picked.
   *
   * Runs in place like every other input. It used to push to
   * `/dashboard/sops/new/text?prompt=…`, which cost a full navigation and a
   * round trip through a URL, and made the fast path the only one with a
   * different address from the four beneath it. The prompt now goes straight
   * into the form as a prop, so it is never length-capped as attacker-supplied
   * URL input and never survives a refresh as a shareable link.
   */
  const handleGenerate = useCallback(async () => {
    if (!canGenerate) return;
    setBusy(true);
    setError(null);

    trackOnboardingStepCompleted("process", custom.trim() ? "custom" : "suggested");
    trackOnboardingMethodChosen("describe");

    // The label, not the generated prompt: this is what gets named back to
    // them in the resume card and the stall email. Awaited, because the next
    // thing on screen starts a generation and the write should not be racing
    // it, but a failure is non-fatal: losing the label costs a personalised
    // reminder later, and stopping here would cost the SOP.
    const result = await saveOnboardingProcess(processLabel ?? "");
    if (result.error) {
      console.warn("[onboarding] could not save process label");
    }

    // A typed process has no pre-built answer; a tapped suggestion does. The
    // prompt is carried either way, so "Start over" lands on a form that can
    // generate for real.
    setTemplateSlug(custom.trim() ? null : selectedId);
    setHandoffPrompt(promptText);
    setMethod("describe");
    wantsFocus.current = false;
    setStep("input");
    setBusy(false);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [canGenerate, custom, processLabel, promptText, selectedId]);

  /** Back out of the input step. The answers behind it are untouched, so the
   *  screen they came from returns exactly as they left it. Someone the
   *  extension dropped straight into step 3 has no answers behind them, so
   *  Back goes to the first unanswered question rather than to a process
   *  screen personalised by a function they never picked. */
  const handleBackFromInput = useCallback(() => {
    setMethod(null);
    setHandoffPrompt(null);
    setTemplateSlug(null);
    setDraftShown(false);
    wantsFocus.current = true;
    setStep(role ? "process" : "role");
    // Same reset the two forward moves make. Without it, coming back from a
    // tall input to a shorter question left the window scrolled past the card,
    // showing a band of empty page until the reader scrolled up themselves.
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [role]);

  // ── Claim variant ────────────────────────────────────────────────────────
  // They arrived with a SOP already saved, so the first-SOP question is
  // already answered and asking it again would be insulting.
  const claimBanner =
    variant === "claim" && claimedSopTitle ? (
      <div className={styles.claimBanner} role="status">
        <Check size={16} aria-hidden="true" className={styles.claimIcon} />
        <span>
          <strong>{claimedSopTitle}</strong> is saved to your library.
        </span>
        {claimedSopId && (
          <Link href={`/dashboard/sops/${claimedSopId}`} className={styles.claimLink}>
            Open it
          </Link>
        )}
      </div>
    ) : null;

  return (
    <div className={styles.page}>
      <div className={draftShown ? `${styles.shell} ${styles.shellWide}` : styles.shell}>
        {claimBanner}

        {/* The four alt-input buttons on step 2 (upload, transcript, record,
            write it myself) answer "which process", not "write it": they open
            OnboardingInputStep in place, but the indicator should keep step 2
            active until a draft actually lands on screen, at which point every
            method (not just "describe") is doing the same thing step 3 always
            meant: reviewing a draft before it saves. */}
        {(() => {
          const generating = step === "input" && draftShown;
          const onProcessScreen = step === "process" || (step === "input" && !generating);
          return (
            <ol className={styles.progress} aria-label="Setup progress">
              <li className={step === "role" ? styles.dotActive : styles.dotDone} aria-current={step === "role" ? "step" : undefined}>
                <span className={styles.srOnly}>Step 1: your function</span>
              </li>
              <li
                className={onProcessScreen ? styles.dotActive : generating ? styles.dotDone : styles.dot}
                aria-current={onProcessScreen ? "step" : undefined}
              >
                <span className={styles.srOnly}>Step 2: which process</span>
              </li>
              <li
                className={generating ? styles.dotActive : styles.dot}
                aria-current={generating ? "step" : undefined}
              >
                <span className={styles.srOnly}>Step 3: write it</span>
              </li>
            </ol>
          );
        })()}

        {step === "input" && method ? (
          <OnboardingInputStep
            method={method}
            plan={plan}
            teams={teams}
            processLabel={processLabel}
            initialPrompt={handoffPrompt ?? undefined}
            department={department ?? undefined}
            autoStart={method === "describe" && !!handoffPrompt && !templateSlug}
            templateSlug={method === "describe" ? templateSlug : null}
            recordingSessionId={recordingSessionId}
            onBack={handleBackFromInput}
            onSkip={() => void handleSkip("input")}
            busy={busy}
            onDraftShown={setDraftShown}
          />
        ) : step === "role" ? (
          <section className={styles.card}>
            <h1 className={styles.heading} tabIndex={-1} ref={headingRef}>
              {variant === "claim"
                ? `Which part of the business do you run, ${firstName}?`
                : `${firstName}, which part of the business do you run?`}
            </h1>
            <p className={styles.sub}>
              This changes the processes we suggest and the job titles that show up in
              your steps. One tap, and you can change it later.
            </p>

            <div className={styles.roleGrid}>
              {ROLE_META.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={role === option.id ? `${styles.roleBtn} ${styles.roleBtnActive}` : styles.roleBtn}
                  onClick={() => void handleRole(option.id)}
                  disabled={busy}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className={styles.footer}>
              <button
                type="button"
                className={styles.skip}
                onClick={() => void handleSkip("role")}
                disabled={busy}
              >
                Skip, take me to my library
              </button>
            </div>
          </section>
        ) : (
          <section className={styles.card}>
            <h1 className={styles.heading} tabIndex={-1} ref={headingRef}>
              What should we write down first?
            </h1>
            <p className={styles.sub}>
              Pick the one that would hurt most if the person who does it left tomorrow.
              You get a full draft to edit, not a blank page.
            </p>

            <div className={styles.suggestions} role="group" aria-label="Suggested processes">
              {suggestions.map((s) => {
                const active = selectedId === s.id && !custom.trim();
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={active ? `${styles.suggestion} ${styles.suggestionActive}` : styles.suggestion}
                    onClick={() => {
                      setSelectedId(s.id);
                      setCustom("");
                      setError(null);
                      revealAction();
                    }}
                    aria-pressed={active}
                    disabled={busy}
                  >
                    <span className={styles.suggestionTitle}>{s.title}</span>
                    <span className={styles.suggestionTrigger}>Runs when: {s.trigger}</span>
                    {active && <Check size={16} className={styles.suggestionCheck} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            <div className={styles.customField}>
              <label htmlFor="onboarding-custom" className={styles.customLabel}>
                Or describe a different one
              </label>
              <textarea
                id="onboarding-custom"
                ref={customRef}
                rows={1}
                className={styles.customInput}
                value={custom}
                maxLength={MAX_CUSTOM}
                placeholder="Describe the process in plain English, like you are explaining it to a new hire. Include the tools, who does what, and any gotchas. More detail means a more accurate draft."
                onChange={(e) => {
                  // Pasted line breaks collapse to spaces. This is the name of
                  // one process, and it is stored as a label and read back in
                  // the resume card and the stall email, where a paragraph
                  // break would render as a broken sentence.
                  const next = e.target.value.replace(/\s*\n+\s*/g, " ");
                  setCustom(next);
                  if (next.trim()) setSelectedId(null);
                  setError(null);
                }}
                onKeyDown={(e) => {
                  // Enter submits, as it did when this was an input. A
                  // textarea that swallowed Enter to add a row would break the
                  // one keystroke people expect to finish this screen.
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (canGenerate && !busy) void handleGenerate();
                  }
                }}
                disabled={busy}
              />
            </div>

            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}

            <div className={styles.actions} ref={actionsRef}>
              <Button onClick={() => void handleGenerate()} disabled={!canGenerate || busy}>
                {busy ? "Opening the editor…" : "Write this SOP"}
                {!busy && <ArrowRight size={16} style={{ marginLeft: "0.375rem" }} aria-hidden="true" />}
              </Button>
            </div>

            <div className={styles.alt}>
              <p className={styles.altLabel}>Or start a different way</p>
              <div className={styles.altRow}>
                <button
                  type="button"
                  className={styles.altBtn}
                  onClick={() => handleAltMethod("document")}
                  disabled={busy}
                >
                  <FileText size={15} aria-hidden="true" />
                  Upload a document
                </button>
                <button
                  type="button"
                  className={styles.altBtn}
                  onClick={() => handleAltMethod("meeting")}
                  disabled={busy}
                >
                  <Mic size={15} aria-hidden="true" />
                  Paste a meeting transcript
                </button>
                <button
                  type="button"
                  className={styles.altBtn}
                  onClick={() => handleAltMethod("record")}
                  disabled={busy}
                >
                  <Video size={15} aria-hidden="true" />
                  Record my screen
                </button>
                <button
                  type="button"
                  className={styles.altBtn}
                  onClick={() => handleAltMethod("manual")}
                  disabled={busy}
                >
                  <PenLine size={15} aria-hidden="true" />
                  Write it myself
                </button>
              </div>
            </div>

            <div className={styles.footer}>
              <button
                type="button"
                className={styles.back}
                onClick={() => {
                  wantsFocus.current = true;
                  setStep("role");
                }}
                disabled={busy}
              >
                Back
              </button>
              <button
                type="button"
                className={styles.skip}
                onClick={() => void handleSkip("process")}
                disabled={busy}
              >
                Skip, take me to my library
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

/** The first 120 characters of a typed description, cut on a word boundary so
 *  the label does not end mid-word. Empty in, empty out. */
function shortLabel(value: string): string {
  const clean = value.trim().replace(/\s+/g, " ");
  if (clean.length <= 120) return clean;
  const cut = clean.slice(0, 120);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 60 ? cut.slice(0, lastSpace) : cut).trimEnd();
}

function selectedTitle(suggestions: ProcessSuggestion[], id: string | null): string | null {
  if (!id) return null;
  return suggestions.find((s) => s.id === id)?.title ?? null;
}

function promptForSelected(suggestions: ProcessSuggestion[], id: string): string {
  const s = suggestions.find((x) => x.id === id);
  return s ? promptForSuggestion(s) : "";
}
