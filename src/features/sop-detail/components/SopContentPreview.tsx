"use client";

import { useState, useCallback, useRef } from "react";
import { ChevronDown, ChevronUp, GitBranch, Flag, Clock, Paperclip, AlertTriangle, CornerDownRight, Workflow, X } from "lucide-react";
import type { SopDraft } from "@/features/sop-generator/types";
import type { SopStep, SopDefinition } from "@/types/supabase";
import { stepType, stepDisplayTitle, isDanglingTarget } from "@/features/sop-generator/lib/step-flow";
import { useStepJump } from "@/features/sop-generator/hooks/useStepJump";
import { sanitizeStepHtml } from "@/features/sop-generator/lib/sanitize-html";
import { highlightDefinitions } from "@/features/sop-generator/lib/highlight-definitions";
import { boldRolesInHtml } from "@/features/sop-generator/lib/bold-roles-in-html";
import StepFlowchart from "@/features/sop-generator/components/StepFlowchart";
import { trackSopLinkFollowed, type SopLinkSurface } from "@/lib/analytics";
import { renderableStepRichText } from "@/lib/redundant-rich-text";
import styles from "./SopDetail.module.css";

function stepKey(step: SopStep, index: number): string {
  return step.id ?? `idx-${index}`;
}

function ChangeDot({ indicator }: { indicator: StepIndicator | null | undefined }): JSX.Element | null {
  if (!indicator) return null;
  return (
    <span
      className={`${styles.stepChangeDot} ${indicator.className}`}
      role="img"
      aria-label={indicator.label}
      title={indicator.label}
    />
  );
}

export interface StepIndicator {
  /** Extra class name applied to the dot, e.g. to color it. */
  className: string;
  /** Accessible/tooltip text, e.g. "Changed". */
  label: string;
}

export interface SopContentPreviewProps {
  draft: SopDraft;
  /**
   * Where this preview is being read. Set on the public surfaces so a
   * followed SOP link is counted against the surface it was followed on;
   * omitted for in-dashboard previews (diffs, version history), where a link
   * click is part of reviewing content rather than navigating a library.
   */
  linkSurface?: SopLinkSurface;
  /** Optional per-step decoration hook (e.g. diff status) - a small dot rendered next to the step title when it returns non-null. */
  stepIndicator?: (step: SopStep, index: number) => StepIndicator | null;
  /** Same idea, one dot per role chip. */
  roleIndicator?: (role: string) => StepIndicator | null;
  /** Same idea, one dot per definition row. */
  definitionIndicator?: (definition: SopDefinition) => StepIndicator | null;
  /** Same idea, one dot per unattached/detached image. */
  unattachedMediaIndicator?: (url: string) => StepIndicator | null;
  titleIndicator?: StepIndicator | null;
  triggerIndicator?: StepIndicator | null;
  notesIndicator?: StepIndicator | null;
}

/**
 * Read-only render of a SOP's full content - title, description, trigger,
 * steps (with rich text/images/SLA/branches), roles, unattached images, and
 * definitions - using the exact same markup and stylesheet as the live SOP
 * detail page's Steps tab. Used anywhere a SOP needs to be previewed or
 * compared without the page's editing/run-mode/header chrome, so what a
 * user sees there matches what they'd see on the real page.
 */
export function SopContentPreview({
  draft,
  linkSurface,
  stepIndicator,
  roleIndicator,
  definitionIndicator,
  unattachedMediaIndicator,
  titleIndicator,
  triggerIndicator,
  notesIndicator,
}: SopContentPreviewProps): JSX.Element {
  const stepCount = draft.steps.length;
  const [collapsed, setCollapsed] = useState<Set<number>>(
    () => new Set(draft.steps.map((_, i) => i).filter((i) => i !== 0))
  );
  const [showFlowchart, setShowFlowchart] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  const toggleStep = useCallback((i: number) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }, []);

  // Following a branch expands the step it lands on, so the reader sees its
  // own answers rather than a collapsed title they have to click open.
  const stepsRef = useRef(draft.steps);
  stepsRef.current = draft.steps;

  const expandBeforeJump = useCallback((key: string) => {
    const index = stepsRef.current.findIndex((s, i) => stepKey(s, i) === key);
    if (index === -1) return;
    setCollapsed((prev) => {
      if (!prev.has(index)) return prev;
      const next = new Set(prev);
      next.delete(index);
      return next;
    });
  }, []);

  const { registerStepNode, jumpToStep, isFlashed } = useStepJump(expandBeforeJump);

  const allCollapsed = collapsed.size === stepCount;
  const toggleCollapseAll = useCallback(() => {
    setCollapsed(allCollapsed ? new Set() : new Set(draft.steps.map((_, i) => i)));
  }, [allCollapsed, draft.steps]);

  // Counted, never intercepted: the link navigates exactly as it would
  // without instrumentation, and a blocked link is a <span> so it is not
  // matched here at all.
  const handleLinkClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!linkSurface) return;
      if ((e.target as HTMLElement).closest?.("a[data-sop-link]")) {
        trackSopLinkFollowed(linkSurface);
      }
    },
    [linkSurface]
  );

  const unattachedMedia = draft.unattachedMedia ?? [];

  return (
    <div className={styles.previewRoot} onClick={handleLinkClick}>
      <h1 className={styles.title}>
        {draft.title} <ChangeDot indicator={titleIndicator} />
      </h1>
      {draft.notes && (
        <p className={styles.description}>
          {highlightDefinitions(draft.notes, draft.definitions, styles.glossaryTerm)} <ChangeDot indicator={notesIndicator} />
        </p>
      )}

      <div className={styles.cardGroup}>
        <div className={styles.card}>
          {draft.trigger && (
            <div className={styles.section}>
              <p className={styles.sectionLabel}>Trigger</p>
              <p className={styles.sectionText}>
                {draft.trigger} <ChangeDot indicator={triggerIndicator} />
              </p>
            </div>
          )}

          <div className={styles.section}>
            <div className={styles.sectionLabelRow}>
              <p className={styles.sectionLabel}>Steps ({stepCount})</p>
              <div className={styles.sectionLabelActions}>
                <button type="button" className={styles.collapseAllBtn} onClick={() => setShowFlowchart((v) => !v)}>
                  <Workflow size={13} aria-hidden="true" /> {showFlowchart ? "Hide flow" : "Show flow"}
                </button>
                <button type="button" className={styles.collapseAllBtn} onClick={toggleCollapseAll}>
                  {allCollapsed ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronUp size={13} aria-hidden="true" />}
                  {allCollapsed ? "Expand all" : "Collapse all"}
                </button>
              </div>
            </div>

            {showFlowchart && (
              <div className={styles.flowchartPanel}>
                <StepFlowchart steps={draft.steps} />
              </div>
            )}

            {stepCount === 0 ? (
              <p className={styles.sectionEmpty}>No steps yet.</p>
            ) : (
              <ol className={styles.stepList}>
                {draft.steps.map((step, i) => {
                  const type = stepType(step);
                  const key = stepKey(step, i);
                  const isLast = i === draft.steps.length - 1;
                  const indicator = stepIndicator ? stepIndicator(step, i) : null;
                  // null for SOPs saved before redundant bodies were stripped
                  // on write - those steps read as title-only.
                  const richText = renderableStepRichText(step);
                  // The header already prints the step title, so a step with
                  // nothing but a title has no body worth opening.
                  const hasDetails =
                    !!richText ||
                    !!step.screenshotUrl ||
                    !!step.extractedMediaUrl ||
                    !!step.narrationTranscript ||
                    !!step.sourceDocRef ||
                    type === "decision";
                  const isOpen = hasDetails && !collapsed.has(i);

                  return (
                    <li
                      key={key}
                      ref={(node) => {
                        registerStepNode(key, node);
                      }}
                      className={`${styles.stepItem}${isFlashed(key) ? ` ${styles.stepItemFlash}` : ""}`}
                    >
                      <div className={styles.stepTrack}>
                        <span
                          className={`${styles.stepNumber} ${
                            type === "decision" ? styles.stepNumberDecision : type === "end" ? styles.stepNumberEnd : ""
                          }`}
                          aria-hidden="true"
                        >
                          {/* Hovering swaps the type icon for the step's
                              number, which branch targets are written in. */}
                          {type === "decision" || type === "end" ? (
                            <>
                              <span className={styles.stepBadgeIcon}>
                                {type === "decision" ? <GitBranch size={12} strokeWidth={2.5} /> : <Flag size={12} strokeWidth={2.5} />}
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
                          onClick={() => hasDetails && toggleStep(i)}
                          aria-expanded={hasDetails ? isOpen : undefined}
                        >
                          <span className={styles.stepTitle}>
                            {highlightDefinitions(stepDisplayTitle(step), draft.definitions, styles.glossaryTerm)}
                            {type === "end" && <span className={styles.stepEndBadge}> · End</span>}
                          </span>
                          <ChangeDot indicator={indicator} />
                          {step.sla && (
                            <>
                              <span className={styles.stepHeaderBreak} aria-hidden="true" />
                              <span className={styles.stepSlaBadge}>
                                <Clock size={11} aria-hidden="true" /> {step.sla}
                              </span>
                            </>
                          )}
                          {hasDetails && (isOpen ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />)}
                        </button>

                        {isOpen && (
                          <div className={styles.stepDetails}>
                            {richText && (
                              <div
                                className={`${styles.stepTextBlock} ${styles.stepText}`}
                                dangerouslySetInnerHTML={{
                                  __html: boldRolesInHtml(sanitizeStepHtml(richText), draft.roles),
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

                            {type === "decision" && (
                              <div className={styles.flowBranchList}>
                                {(step.branches ?? []).map((branch) => {
                                  const dangling = isDanglingTarget(draft.steps, branch.targetStepId);
                                  const target = draft.steps.find((s) => s.id === branch.targetStepId);
                                  return (
                                    <div key={branch.id} className={styles.flowBranchRow}>
                                      <CornerDownRight size={12} strokeWidth={2.25} className={styles.flowBranchIcon} aria-hidden="true" />
                                      <span className={styles.flowBranchLabel}>{branch.label.trim() || "Untitled answer"}</span>
                                      {dangling ? (
                                        <span className={styles.flowBranchWarning}>
                                          <AlertTriangle size={11} strokeWidth={2.25} aria-hidden="true" />
                                          Deleted step
                                        </span>
                                      ) : branch.targetStepId === null ? (
                                        <span className={styles.flowBranchTargetPill}>
                                          <Flag size={10} strokeWidth={2.5} aria-hidden="true" />
                                          Ends procedure
                                        </span>
                                      ) : (
                                        /* The pill is the branch's "go to step
                                           N": clicking it scrolls there and
                                           flashes the step, so a reader can
                                           follow a branch without hunting for
                                           the number by hand. */
                                        <button
                                          type="button"
                                          className={`${styles.flowBranchTargetPill} ${styles.flowBranchTargetJump}`}
                                          onClick={() => jumpToStep(target ? stepKey(target, draft.steps.indexOf(target)) : null)}
                                          aria-label={target ? `Go to step ${target.order}: ${stepDisplayTitle(target)}` : undefined}
                                          title={target ? `Go to step ${target.order}` : undefined}
                                        >
                                          <span className={styles.flowBranchTargetNum}>{target?.order}</span>
                                          {target ? stepDisplayTitle(target) : ""}
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                                {(step.branches ?? []).length === 0 && <p className={styles.flowBranchEmpty}>No answers added yet</p>}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>

        {draft.roles.length > 0 && (
          <div className={styles.printGroup}>
            <div className={styles.section}>
              <p className={styles.sectionLabel}>Roles</p>
              <div className={styles.rolesRow}>
                {draft.roles.map((role) => (
                  <span key={role} className={styles.roleChip}>
                    {role} <ChangeDot indicator={roleIndicator ? roleIndicator(role) : null} />
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {unattachedMedia.length > 0 && (
          <div className={styles.printGroup}>
            <div className={styles.section}>
              <p className={styles.sectionLabel}>
                {unattachedMedia.length} {unattachedMedia.length === 1 ? "Image" : "Images"}
              </p>
              <div className={styles.attachmentsGrid}>
                {unattachedMedia.map((url) => (
                  <div key={url} className={styles.attachmentCard}>
                    <button type="button" className={styles.attachmentThumbWrap} onClick={() => setLightboxImage(url)} aria-label="View larger image">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="Extracted from source document" className={styles.attachmentThumb} />
                    </button>
                    <ChangeDot indicator={unattachedMediaIndicator ? unattachedMediaIndicator(url) : null} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {draft.definitions.length > 0 && (
          <div className={styles.printGroup}>
            <div className={styles.section}>
              <p className={styles.sectionLabel}>Definitions</p>
              <dl className={styles.definitionsList}>
                {draft.definitions.map((d) => (
                  <div key={d.term} className={styles.definitionRow}>
                    <dt className={styles.definitionTerm}>{d.term}:</dt>
                    <dd className={styles.definitionText}>{d.definition}</dd>
                    <ChangeDot indicator={definitionIndicator ? definitionIndicator(d) : null} />
                  </div>
                ))}
              </dl>
            </div>
          </div>
        )}
      </div>

      {lightboxImage && (
        <div className={styles.overlay} onClick={() => setLightboxImage(null)}>
          <div className={styles.lightbox} onClick={(e) => e.stopPropagation()}>
            <button type="button" className={styles.lightboxClose} onClick={() => setLightboxImage(null)} aria-label="Close">
              <X size={18} aria-hidden="true" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={lightboxImage} alt="Enlarged view" className={styles.lightboxImage} />
          </div>
        </div>
      )}
    </div>
  );
}

export default SopContentPreview;
