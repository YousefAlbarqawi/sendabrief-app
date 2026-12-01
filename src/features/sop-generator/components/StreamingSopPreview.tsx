"use client";

import { useEffect, useRef } from "react";
import { Clock, Flag, GitBranch, LocateFixed, Pencil } from "lucide-react";
import type { InputType } from "@/types/supabase";
import type { SopGenerationProgress } from "@/lib/sop-stream";
import { InlineMultiline } from "@/features/sop-generator/components/InlineMultiline";
import { INPUT_TYPE_LABELS } from "@/features/sop-generator/components/SopDraftEditor";
import { sanitizeStepHtml } from "@/features/sop-generator/lib/sanitize-html";
import { useStepJump } from "@/features/sop-generator/hooks/useStepJump";
import styles from "@/features/sop-detail/components/SopDetail.module.css";
import page from "@/app/try/try.module.css";
import local from "./StreamingSopPreview.module.css";

/**
 * The SOP as it is being written, in the editor it is about to become.
 *
 * Used by every generation surface in the app: the public /try generator, the
 * dashboard's text, meeting and document intakes, and onboarding. Each of
 * those hands the finished draft to the same SopDraftEditor, so each shows
 * the same card filling in first.
 *
 * This deliberately renders SopDetail.module.css and the editor's own markup
 * rather than a lookalike: same card, same header strip, same inline title
 * and trigger fields, same numbered step rows with their connectors and
 * decision/end markers. When the finished draft arrives and SopDraftEditor
 * takes over, nothing moves - the fields simply become editable.
 *
 * Two differences, both honest ones. The "Editing" tag reads "Writing" with a
 * live dot while the model is still going, and the whole card is inert: the
 * fields are read-only and untabbable, and the editing affordances (the
 * rich-text toolbar, the per-step menu, "+ Add" buttons) are left out, because
 * there is nothing to edit until the draft lands. Everything else you see
 * here is the real document, including each step's details body and the
 * glossary, both rendered through the same conversion the finished draft uses.
 */

interface StreamingSopPreviewProps {
  /** Latest partial SOP, or null before the first token arrives. */
  progress: SopGenerationProgress | null;
  /** What is happening while there is nothing to show yet (transcribing, etc). */
  label: string;
  /** Drives the meta strip's type label, exactly as the finished draft does. */
  inputType: InputType;
  /**
   * The verb for the per-step status. Defaults to "Writing", which is what a
   * model is doing. The template path passes "Adding", because nothing is
   * being written: a stored procedure is being laid out.
   */
  verb?: string;
  /**
   * Wraps the card in /try's banner and card shell. On the marketing page the
   * finished draft is rendered inside those, so the preview has to be too or
   * the page jumps when it lands. Dashboard hosts already provide their own
   * shell and leave this off.
   */
  standalone?: boolean;
  /**
   * Pulls the top of the card into view on mount. On by default, because most
   * hosts swap this in below a form the person just submitted. A batch of
   * documents turns it off: its tabs mount a preview every time you switch
   * file, and scrolling the page on each switch would fight the click.
   */
  scrollOnMount?: boolean;
  /**
   * Replaces the "Writing step N" status. A batch's tabs use it: a file that
   * has finished while its siblings are still going is shown by this same
   * card, and it should not claim to still be writing.
   */
  headline?: string;
  /**
   * Whether this card is still filling in. Off drops the live dot and the
   * busy state, for the finished-but-not-yet-reviewed case above.
   */
  live?: boolean;
}

/** Placeholder rows, so the card has its final shape before content lands. */
const GHOST_ROWS = [0, 1, 2];

export function StreamingSopPreview({
  progress,
  label,
  inputType,
  verb = "Writing",
  standalone = false,
  scrollOnMount = true,
  headline: headlineOverride,
  live = true,
}: StreamingSopPreviewProps): JSX.Element {
  const root = useRef<HTMLDivElement>(null);

  // The card grows downwards as steps land, so a visitor who submitted from
  // halfway down the page would watch it fill in below the fold. Pull the top
  // of it into view once, on the swap.
  useEffect(() => {
    if (!scrollOnMount) return;
    root.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [scrollOnMount]);

  // Following a branch works here as it does in the finished editor, with one
  // difference the streaming case forces: a decision is usually written before
  // the step it routes to, so the jump button only appears once that step has
  // actually landed. Steps are addressed by order because they have no ids
  // until the draft is saved.
  const { registerStepNode, jumpToStep, isFlashed } = useStepJump();

  const steps = progress?.steps ?? [];
  const definitions = progress?.definitions ?? [];
  const stepTextByOrder = new Map(steps.map((s) => [s.order, s.text]));
  const headline =
    headlineOverride ??
    (steps.length > 0
      ? `${verb} step ${steps.length}`
      : progress?.title
      ? "Working out the steps"
      : label);

  const card = (
      <div className={styles.cardGroup}>
      <div className={styles.card}>
        <div className={styles.editHeader}>
          <div className={styles.editHeaderRow}>
            <div className={styles.editHeaderMeta}>
              {/* Sits where the "Editing" tag will, and is replaced by it. */}
              <span className={`${styles.editingTag} ${local.writingTag}`} role="status">
                {live && <span className={local.pulse} aria-hidden="true" />}
                {headline}
              </span>
              <span className={styles.editHeaderMetaItem}>
                {INPUT_TYPE_LABELS[inputType] ?? inputType}
              </span>
              <span className={styles.editHeaderMetaItem}>
                {steps.length} {steps.length === 1 ? "step" : "steps"}
              </span>
            </div>
          </div>

          <div className={styles.editTitleWrap}>
            <InlineMultiline
              value={progress?.title ?? ""}
              onChange={NOOP}
              placeholder="SOP title"
              ariaLabel="SOP title"
              className={styles.editTitleField}
              readOnly
            />
          </div>
          <div className={styles.editDescriptionWrap}>
            <InlineMultiline
              value={progress?.description ?? ""}
              onChange={NOOP}
              placeholder="What is this process for, and when should someone follow it?"
              ariaLabel="Description"
              className={styles.sectionText}
              readOnly
            />
          </div>
          <div className={styles.editTriggerWrap}>
            <span className={styles.editTriggerLabel}>Trigger</span>
            <InlineMultiline
              value={progress?.trigger ?? ""}
              onChange={NOOP}
              placeholder="What starts this process? e.g. Client signs the contract"
              ariaLabel="Trigger"
              className={styles.editTriggerField}
              readOnly
            />
          </div>
        </div>

        <div className={styles.section}>
          <div className={styles.sectionLabelRow}>
            <p className={styles.sectionLabel}>
              {steps.length} {steps.length === 1 ? "Step" : "Steps"}
            </p>
          </div>

          {steps.length > 0 ? (
            <ol className={styles.stepList}>
              {steps.map((step, i) => (
                <li
                  key={step.order}
                  ref={(node) => {
                    registerStepNode(String(step.order), node);
                  }}
                  className={`${styles.stepItem} ${styles.stepItemEditing} ${local.stepIn}${
                    isFlashed(String(step.order)) ? ` ${styles.stepItemFlash}` : ""
                  }`}
                >
                  <div className={styles.stepTrack}>
                    <span
                      className={`${styles.stepNumber}${
                        step.type === "decision"
                          ? ` ${styles.stepNumberDecision}`
                          : step.type === "end"
                          ? ` ${styles.stepNumberEnd}`
                          : ""
                      }`}
                      aria-hidden="true"
                    >
                      {/* Hovering swaps the type icon for the step's number,
                          which branch targets are written in. */}
                      {step.type === "decision" || step.type === "end" ? (
                        <>
                          <span className={styles.stepBadgeIcon}>
                            {step.type === "decision" ? (
                              <GitBranch size={11} strokeWidth={2.5} />
                            ) : (
                              <Flag size={11} strokeWidth={2.5} />
                            )}
                          </span>
                          <span className={styles.stepBadgeOrder}>{step.order}</span>
                        </>
                      ) : (
                        step.order
                      )}
                    </span>
                    {i < steps.length - 1 && (
                      <span className={styles.stepConnector} aria-hidden="true" />
                    )}
                  </div>
                  <div className={`${styles.stepBody} ${styles.stepBodyEditing}`}>
                    <input
                      type="text"
                      value={step.text}
                      readOnly
                      tabIndex={-1}
                      aria-label={`Step ${step.order} title`}
                      className={styles.stepTitleInput}
                    />
                    {/* Same label the editor puts on an end step, for the same
                        reason: an end can land mid-list when a branch finishes
                        early, and the flag alone doesn't say so. */}
                    {step.type === "end" && (
                      <p className={styles.stepEndNote}>
                        <Flag
                          size={12}
                          strokeWidth={2.25}
                          className={styles.stepSlaIcon}
                          aria-hidden="true"
                        />
                        Ends this path
                      </p>
                    )}
                    {step.type !== "end" && (
                      <div className={styles.stepSlaRow}>
                        <Clock
                          size={12}
                          strokeWidth={2.25}
                          className={styles.stepSlaIcon}
                          aria-hidden="true"
                        />
                        <input
                          type="text"
                          value={step.due ?? ""}
                          readOnly
                          tabIndex={-1}
                          placeholder="Due: e.g. Within 24 hours (optional)"
                          aria-label={`Step ${step.order} due time`}
                          className={styles.stepSlaInput}
                        />
                      </div>
                    )}
                    {step.type === "decision" && step.branches?.length ? (
                      <div className={styles.answersSection}>
                        <p className={styles.answersLabel}>Answers</p>
                        {step.branches.map((branch, b) => (
                          <div key={b} className={styles.answerRow}>
                            <input
                              type="text"
                              value={branch.label}
                              readOnly
                              tabIndex={-1}
                              aria-label="Answer label"
                              className={styles.answerLabelInput}
                            />
                            <span className={styles.answerArrow} aria-hidden="true">
                              →
                            </span>
                            {/* The editor's own control, holding only the
                                target this branch currently names. A branch
                                routinely points ahead of where the model has
                                got to, so the destination is shown by number
                                until that step exists to be named. */}
                            <select
                              value="target"
                              onChange={NOOP}
                              tabIndex={-1}
                              aria-label="Leads to"
                              className={styles.answerTargetSelect}
                            >
                              <option value="target">{targetLabel(branch.targetOrder, stepTextByOrder)}</option>
                            </select>
                            {/* Absent until the step this branch names has
                                streamed in: there is nothing to scroll to
                                before then. */}
                            {branch.targetOrder != null && stepTextByOrder.has(branch.targetOrder) && (
                              <button
                                type="button"
                                onClick={() => jumpToStep(String(branch.targetOrder))}
                                aria-label={`Go to step ${branch.targetOrder}`}
                                title={`Go to step ${branch.targetOrder}`}
                                className={styles.answerJumpBtn}
                              >
                                <LocateFixed size={12} strokeWidth={2.25} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {step.richText ? (
                      // Same wrapper the editor's RichTextEditor renders into,
                      // minus its toolbar. Sanitised on the way in, exactly as
                      // the read-only SOP viewer does with the same HTML.
                      <div className={`${styles.richTextWrap} ${local.detailsBody}`}>
                        <div
                          className={styles.richEditable}
                          dangerouslySetInnerHTML={{
                            __html: sanitizeStepHtml(step.richText),
                          }}
                        />
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <ol className={styles.stepList}>
              {GHOST_ROWS.map((row, i) => (
                <li key={row} className={styles.stepItem} aria-hidden="true">
                  <div className={styles.stepTrack}>
                    <span className={`${styles.stepNumber} ${local.ghostNumber}`} />
                    {i < GHOST_ROWS.length - 1 && (
                      <span className={styles.stepConnector} />
                    )}
                  </div>
                  <div className={styles.stepBody}>
                    <div className={local.ghostLine} />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* Glossary. The model writes this after every step, so it is the last
            thing to fill in. Rendered from the start, empty, because that is
            what the finished editor shows when there are no acronyms. */}
        <div className={styles.section}>
          <div className={styles.sectionLabelRow}>
            <p className={styles.sectionLabel}>
              {definitions.length > 0
                ? `${definitions.length} ${definitions.length === 1 ? "Definition" : "Definitions"}`
                : "Definitions"}
            </p>
          </div>
          {definitions.length === 0 && (
            <p className={styles.definitionsEmptyHint}>
              Spell out any acronyms or abbreviations used in this SOP, e.g. ICS: Incident
              Command System.
            </p>
          )}
          <div className={styles.definitionsEditList}>
            {definitions.map((definition, i) => (
              <div key={i} className={`${styles.definitionEditRow} ${local.stepIn}`}>
                <input
                  type="text"
                  value={definition.term}
                  readOnly
                  tabIndex={-1}
                  aria-label="Acronym"
                  className={styles.definitionTermInput}
                  style={{ width: `${Math.max(definition.term.length, 3) + 1}ch` }}
                />
                <span className={styles.definitionColon} aria-hidden="true">
                  :
                </span>
                <input
                  type="text"
                  value={definition.definition ?? ""}
                  readOnly
                  tabIndex={-1}
                  aria-label="Expansion"
                  className={styles.definitionTextInput}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
      </div>
  );

  if (!standalone) {
    // data-ph-mask: this is the user's own process content, rendered as text
    // rather than inputs the session recorder already masks.
    return (
      <div className={local.root} ref={root} data-ph-mask aria-busy={live}>
        {card}
      </div>
    );
  }

  return (
    // Same wrapper, banner slot and shell as AnonSopResult, so the finished
    // draft replaces this without the page moving under the visitor.
    <div className={page.result} ref={root} aria-busy="true">
      <div className={`${page.resultBanner} ${local.writingBanner}`}>
        <Pencil size={16} aria-hidden="true" />
        <span>
          Your SOP is being written below. Every step lands as it is drafted,
          and all of it is yours to edit the moment it finishes.
        </span>
      </div>
      <div className={`${page.editorShell} ${local.root}`} data-ph-mask>
        {card}
      </div>
    </div>
  );
}

/** Stable identity, so the read-only fields don't churn on every render. */
function NOOP(): void {}

/**
 * How a branch's destination reads, in the editor's own wording.
 *
 * Three cases, because a decision is written before the steps it routes to:
 * no target at all, a target that has already been written (name it), and a
 * target the model has numbered but not yet reached (number it, and let the
 * title fill in when that step arrives).
 */
function targetLabel(
  targetOrder: number | null,
  stepTextByOrder: Map<number, string>
): string {
  if (targetOrder == null) return "Ends the procedure";
  const text = stepTextByOrder.get(targetOrder)?.trim();
  return text ? `Step ${targetOrder}: ${text}` : `Step ${targetOrder}`;
}
