"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  CornerDownRight,
  Flag,
  GitBranch,
  Loader2,
  Paperclip,
  RotateCcw,
  X,
} from "lucide-react";
import type { SopStep, SopDefinition } from "@/types/supabase";
import { stepType, stepDisplayTitle } from "@/features/sop-generator/lib/step-flow";
import { sanitizeStepHtml } from "@/features/sop-generator/lib/sanitize-html";
import { highlightDefinitions } from "@/features/sop-generator/lib/highlight-definitions";
import { boldRolesInHtml } from "@/features/sop-generator/lib/bold-roles-in-html";
import { renderableStepRichText } from "@/lib/redundant-rich-text";
import { pickResolvedRichText, type ResolvedRichTextMap } from "@/lib/resolved-rich-text";
import { useWalkthrough } from "@/features/sop-detail/hooks/useWalkthrough";
import styles from "./SopDetail.module.css";

function stepKey(step: SopStep, index: number): string {
  return step.id ?? `idx-${index}`;
}

export interface SopWalkthroughProps {
  steps: SopStep[];
  roles: string[];
  definitions: SopDefinition[];
  /** Server-resolved SOP links for this reader, when the surface has them. */
  resolvedRichText?: ResolvedRichTextMap;
  /** Fired once, when the reader confirms they're done with the run. */
  onFinish?: (doneCount: number) => void;
  /** Fired on every move, so the host can record run progress. */
  onProgress?: (doneCount: number, finished: boolean) => void;
  /** Label of the action that closes out the run. */
  finishLabel?: string;
  finishing?: boolean;
  finishError?: string | null;
  /** Shown instead of the finish action once the outcome is already recorded. */
  finishedNote?: string | null;
}

/**
 * Runs a SOP one step at a time using the same step list the page renders in
 * read mode - same numbers, titles, bodies and branch rows - so running a
 * procedure looks like reading it, only shorter: steps appear as they are
 * reached instead of all at once.
 *
 * Checking off a step reveals the next one. A decision step's branch rows are
 * buttons rather than labels, and the answer picked decides which step comes
 * next, so the reader walks the single path their answers describe. The run
 * ends at an end step, an answer that ends the procedure, or the last step.
 */
export function SopWalkthrough({
  steps,
  roles,
  definitions,
  resolvedRichText,
  onFinish,
  onProgress,
  finishLabel = "Finish",
  finishing = false,
  finishError = null,
  finishedNote = null,
}: SopWalkthroughProps): JSX.Element {
  const { completed, current, finished, doneCount, answer, next, back, restart } =
    useWalkthrough(steps);

  // Steps already checked off collapse back to a title line, exactly like
  // read mode - reopenable, since a reader often wants to look back.
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  useEffect(() => {
    onProgress?.(doneCount, finished);
  }, [onProgress, doneCount, finished]);

  // Moving on reveals a step below the fold on a long path, so the step now
  // being worked on is brought into view - "nearest" and only after a move,
  // so the page never jumps while the reader is still reading.
  const currentRef = useRef<HTMLLIElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);
  const settled = useRef(false);
  const currentVisitId = current?.visitId ?? null;

  useEffect(() => {
    if (!settled.current) {
      settled.current = true;
      return;
    }
    const target = finished ? footerRef.current : currentRef.current;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    target?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" });
  }, [currentVisitId, finished]);

  // An open image takes Escape for itself, so the key closes the image rather
  // than the run screen hosting this walkthrough. Capture phase, so it runs
  // before any listener the host put on the window.
  useEffect(() => {
    if (!lightboxImage) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setLightboxImage(null);
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [lightboxImage]);

  const toggleStop = useCallback((visitId: string) => {
    setExpanded((prev) => {
      const nextSet = new Set(prev);
      if (nextSet.has(visitId)) nextSet.delete(visitId);
      else nextSet.add(visitId);
      return nextSet;
    });
  }, []);

  const handleFinish = useCallback(() => {
    onFinish?.(doneCount);
  }, [onFinish, doneCount]);

  const visible = current ? [...completed, current] : completed;

  if (steps.length === 0) {
    return <p className={styles.sectionEmpty}>No steps yet.</p>;
  }

  return (
    <>
      <ol className={styles.stepList}>
        {visible.map((stop, position) => {
          const step = steps[stop.index];
          if (!step) return null;

          const type = stepType(step);
          const isCurrent = !finished && position === visible.length - 1;
          const isLast = position === visible.length - 1;
          const richText = renderableStepRichText(step);
          const branches = step.branches ?? [];
          const isDecision = type === "decision" && branches.length > 0;
          const hasDetails =
            !!richText ||
            !!step.screenshotUrl ||
            !!step.extractedMediaUrl ||
            !!step.narrationTranscript ||
            !!step.sourceDocRef ||
            isDecision;
          // The step being worked on stays open; a finished one behaves like
          // read mode's collapsible step.
          const isOpen = isCurrent || (hasDetails && expanded.has(stop.visitId));

          return (
            <li
              key={stop.visitId}
              ref={isCurrent ? currentRef : undefined}
              className={`${styles.stepItem} ${styles.walkStepEnter}`}
            >
              <div className={styles.stepTrack}>
                <span
                  className={`${styles.stepNumber} ${
                    !isCurrent
                      ? styles.stepNumberChecked
                      : type === "decision"
                        ? styles.stepNumberDecision
                        : type === "end"
                          ? styles.stepNumberEnd
                          : ""
                  }`}
                  aria-hidden="true"
                >
                  {!isCurrent ? (
                    /* Mounted fresh the moment a step is checked off, so the
                       tick plays its pop once and never again. */
                    <span className={styles.walkCheckPop}>
                      <Check size={13} strokeWidth={3} />
                    </span>
                  ) : type === "decision" || type === "end" ? (
                    <>
                      <span className={styles.stepBadgeIcon}>
                        {type === "decision" ? (
                          <GitBranch size={12} strokeWidth={2.5} />
                        ) : (
                          <Flag size={12} strokeWidth={2.5} />
                        )}
                      </span>
                      <span className={styles.stepBadgeOrder}>{step.order}</span>
                    </>
                  ) : (
                    step.order
                  )}
                </span>
                {!isLast && <span className={styles.stepConnector} aria-hidden="true" />}
              </div>

              <div className={styles.stepBody}>
                <button
                  type="button"
                  className={styles.stepHeaderRow}
                  onClick={() => !isCurrent && hasDetails && toggleStop(stop.visitId)}
                  aria-expanded={hasDetails ? isOpen : undefined}
                >
                  <span className={styles.stepTitle}>
                    {highlightDefinitions(stepDisplayTitle(step), definitions, styles.glossaryTerm)}
                    {type === "end" && <span className={styles.stepEndBadge}> · End</span>}
                  </span>
                  {step.sla && (
                    <>
                      <span className={styles.stepHeaderBreak} aria-hidden="true" />
                      <span className={styles.stepSlaBadge}>
                        <Clock size={11} aria-hidden="true" /> {step.sla}
                      </span>
                    </>
                  )}
                  {!isCurrent &&
                    hasDetails &&
                    (isOpen ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />)}
                </button>

                {/* The answer given on a decision step: the reason the path
                    went this way, or - on a step whose answer loops back to
                    itself - why the reader is still standing on it. */}
                {stop.answer && (
                  <p className={styles.walkAnswer}>
                    <CornerDownRight size={12} strokeWidth={2.25} className={styles.flowBranchIcon} aria-hidden="true" />
                    {isCurrent ? (
                      <>
                        You answered <strong>{stop.answer.label}</strong>, which repeats this step
                        {stop.repeats > 1 ? ` (${stop.repeats} times so far)` : ""}. Do it again, then
                        answer once more.
                      </>
                    ) : (
                      <>
                        You answered <strong>{stop.answer.label}</strong>
                      </>
                    )}
                  </p>
                )}

                {isOpen && (
                  <div className={styles.stepDetails}>
                    {richText && (
                      <div
                        className={`${styles.stepTextBlock} ${styles.stepText}`}
                        dangerouslySetInnerHTML={{
                          __html: boldRolesInHtml(
                            sanitizeStepHtml(
                              pickResolvedRichText(resolvedRichText, stepKey(step, stop.index), richText)
                            ),
                            roles
                          ),
                        }}
                      />
                    )}

                    {step.screenshotUrl && (
                      <button
                        type="button"
                        className={styles.stepScreenshotWrap}
                        onClick={() => setLightboxImage(step.screenshotUrl!)}
                        aria-label="View larger image"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={step.screenshotUrl} alt="" className={styles.stepScreenshot} />
                      </button>
                    )}

                    {!step.screenshotUrl && step.extractedMediaUrl && (
                      <button
                        type="button"
                        className={styles.stepScreenshotWrap}
                        onClick={() => setLightboxImage(step.extractedMediaUrl!)}
                        aria-label="View larger image"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={step.extractedMediaUrl} alt="" className={styles.stepScreenshot} />
                      </button>
                    )}

                    {step.narrationTranscript && (
                      <p className={styles.stepNarration}>
                        <span className={styles.stepNarrationLabel}>Narration </span>
                        {step.narrationTranscript}
                      </p>
                    )}

                    {step.sourceDocRef && (
                      <p className={styles.stepSourceRef}>
                        <Paperclip size={11} aria-hidden="true" /> From {step.sourceDocRef.fileName}
                        {step.sourceDocRef.page ? `, page ${step.sourceDocRef.page}` : ""}
                        {step.sourceDocRef.section ? `: ${step.sourceDocRef.section}` : ""}
                      </p>
                    )}

                    {/* Read mode lists where each answer leads; here the same
                        rows are the way forward, so they're buttons. */}
                    {isDecision && (
                      <div className={styles.flowBranchList}>
                        {branches.map((branch) => {
                          const label = branch.label.trim() || "Untitled answer";
                          if (!isCurrent) {
                            return (
                              <div key={branch.id} className={styles.flowBranchRow}>
                                <CornerDownRight size={12} strokeWidth={2.25} className={styles.flowBranchIcon} aria-hidden="true" />
                                <span className={styles.flowBranchLabel}>{label}</span>
                              </div>
                            );
                          }
                          return (
                            <button
                              key={branch.id}
                              type="button"
                              className={styles.walkChoice}
                              onClick={() => answer(branch.id)}
                            >
                              <CornerDownRight size={12} strokeWidth={2.25} className={styles.flowBranchIcon} aria-hidden="true" />
                              <span className={styles.flowBranchLabel}>{label}</span>
                              {branch.targetStepId === null && (
                                <span className={styles.walkChoiceHint}>Ends the procedure</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {isCurrent && !isDecision && (
                  <div className={styles.walkActions}>
                    <button type="button" className={styles.ackBtn} onClick={next}>
                      <Check size={13} strokeWidth={3} aria-hidden="true" />
                      {type === "end" ? "Done, end here" : "Done, next step"}
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {(finished || completed.length > 0) && (
        <div className={styles.walkFooter} ref={footerRef}>
          {finished && (
            <span className={styles.walkFooterText}>
              End of this path · {doneCount} {doneCount === 1 ? "step" : "steps"} done.
            </span>
          )}
          {finished &&
            (finishedNote ? (
              <span className={styles.walkFooterDone}>{finishedNote}</span>
            ) : (
              onFinish && (
                <button type="button" className={styles.ackBtn} onClick={handleFinish} disabled={finishing}>
                  {finishing ? (
                    <Loader2 size={13} className={styles.ackSpinner} aria-hidden="true" />
                  ) : (
                    <Check size={13} strokeWidth={3} aria-hidden="true" />
                  )}
                  {finishLabel}
                </button>
              )
            ))}
          {completed.length > 0 && (
            <button type="button" className={styles.collapseAllBtn} onClick={back}>
              <ArrowLeft size={13} aria-hidden="true" /> Back a step
            </button>
          )}
          {finished && (
            <button type="button" className={styles.collapseAllBtn} onClick={restart}>
              <RotateCcw size={13} aria-hidden="true" /> Start over
            </button>
          )}
        </div>
      )}

      {finishError && <p className={styles.ackError}>{finishError}</p>}

      {lightboxImage && (
        <div className={styles.overlay} onClick={() => setLightboxImage(null)}>
          <div className={styles.lightbox} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={styles.lightboxClose}
              onClick={() => setLightboxImage(null)}
              aria-label="Close"
            >
              <X size={18} aria-hidden="true" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={lightboxImage} alt="Enlarged view" className={styles.lightboxImage} />
          </div>
        </div>
      )}
    </>
  );
}

export default SopWalkthrough;
