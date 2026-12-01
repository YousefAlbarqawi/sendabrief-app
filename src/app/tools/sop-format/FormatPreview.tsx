import type { JSX } from "react";
import { GitBranch, Flag, Clock, CornerDownRight } from "lucide-react";
import { splitByTerms } from "@/features/sop-generator/lib/term-matching";
import { useStepJump } from "@/features/sop-generator/hooks/useStepJump";
import { ENDS, displayTitle, shortTitle } from "./builder-types";
import type { Definition, Step } from "./builder-types";
import styles from "./tool.module.css";

/**
 * Read-only render of what the builder is producing.
 *
 * Structure, order, and treatment are copied from the product's own reader
 * (`SopContentPreview` / `SopDetail.module.css`): description under the title,
 * then a card of Trigger, Steps, Roles, Definitions, with the numbered track,
 * the purple decision badge, the red ending badge, the SLA pill, and branch
 * rows whose target pill names the step it leads to. Role names are bolded
 * inside step details the same way `boldRolesInHtml` does it in the app, and
 * through the same matcher, so short roles like "IT" behave identically here.
 */

interface FormatPreviewProps {
  title: string;
  description: string;
  trigger: string;
  /** Steps that will actually be exported, in export order. */
  steps: ReadonlyArray<Step>;
  roles: ReadonlyArray<string>;
  definitions: ReadonlyArray<Definition>;
  owner: string;
  /** Human-readable cadence, already resolved from the product's labels. */
  reviewCadence: string;
}

/** Bolds role names in plain text, the app's rule applied without HTML. */
function withBoldRoles(text: string, roles: ReadonlyArray<string>): JSX.Element {
  const entries = roles.map((r) => ({ match: r.trim() })).filter((e) => e.match);
  return (
    <>
      {splitByTerms(text, entries).map((part, i) =>
        part.entry ? <strong key={i}>{part.text}</strong> : <span key={i}>{part.text}</span>
      )}
    </>
  );
}

export function FormatPreview({
  title,
  description,
  trigger,
  steps,
  roles,
  definitions,
  owner,
  reviewCadence,
}: FormatPreviewProps): JSX.Element {
  // Only rendered from the client-side builder, so hooks are fine here.
  const { registerStepNode, jumpToStep, isFlashed } = useStepJump();

  const orderOf = new Map(steps.map((s, i) => [s.id, i + 1]));
  const namedDefinitions = definitions.filter(
    (d) => d.term.trim().length > 0 && d.definition.trim().length > 0
  );

  return (
    <div className={styles.previewCard}>
      {/* A <p>, not a heading: this is the title of the document being built
          inside the preview, not a section of the page. As an h3 it sat between
          the page h1 and the first h2, which reads as a broken outline to a
          crawler and to a screen reader skimming headings. */}
      <p className={styles.previewTitle}>{title.trim() || "Untitled procedure"}</p>
      {description.trim() && <p className={styles.previewDescription}>{description}</p>}

      <div className={styles.previewSection}>
        <p className={styles.previewSectionLabel}>Trigger</p>
        {trigger.trim() ? (
          <p className={styles.previewText}>{trigger}</p>
        ) : (
          <p className={styles.previewEmpty}>No trigger yet.</p>
        )}
      </div>

      <div className={styles.previewSection}>
        <p className={styles.previewSectionLabel}>Steps ({steps.length})</p>
        {steps.length === 0 ? (
          <p className={styles.previewEmpty}>No steps yet.</p>
        ) : (
          <ol className={styles.pStepList}>
            {steps.map((step, i) => {
              const order = i + 1;
              const isLast = i === steps.length - 1;
              const answers = step.branches.filter((b) => b.label.trim().length > 0);
              return (
                <li
                  key={step.id}
                  ref={(node) => {
                    registerStepNode(step.id, node);
                  }}
                  className={`${styles.pStepItem}${isFlashed(step.id) ? ` ${styles.stepRowFlash}` : ""}`}
                >
                  <div className={styles.pStepTrack}>
                    <span
                      className={`${styles.pStepNumber} ${
                        step.kind === "decision"
                          ? styles.pStepNumberDecision
                          : step.kind === "end"
                            ? styles.pStepNumberEnd
                            : ""
                      }`}
                      aria-hidden="true"
                    >
                      {/* Hovering swaps the type icon for the step's number,
                          which the branch lines below name. */}
                      {step.kind === "decision" || step.kind === "end" ? (
                        <>
                          <span className={styles.stepNumIcon}>
                            {step.kind === "decision" ? (
                              <GitBranch size={11} strokeWidth={2.5} />
                            ) : (
                              <Flag size={11} strokeWidth={2.5} />
                            )}
                          </span>
                          <span className={styles.stepNumOrder}>{order}</span>
                        </>
                      ) : (
                        order
                      )}
                    </span>
                    {!isLast && <span className={styles.pStepConnector} aria-hidden="true" />}
                  </div>

                  <div className={styles.pStepBody}>
                    <p className={styles.pStepTitle}>
                      {displayTitle(step, order)}
                      {step.kind === "end" && (
                        <span className={styles.pStepEndBadge}> · End</span>
                      )}
                      {step.kind !== "end" && step.sla.trim() && (
                        <span className={styles.pStepSlaBadge}>
                          <Clock size={10} aria-hidden="true" /> {step.sla.trim()}
                        </span>
                      )}
                    </p>

                    {step.details.trim() && (
                      <div className={styles.pStepTextBlock}>
                        {withBoldRoles(step.details, roles)}
                      </div>
                    )}

                    {step.kind === "decision" && (
                      <div className={styles.pBranchList}>
                        {answers.length === 0 ? (
                          <p className={styles.pBranchEmpty}>No answers added yet</p>
                        ) : (
                          answers.map((b) => {
                            const targetOrder =
                              b.target === ENDS ? undefined : orderOf.get(b.target);
                            const target = steps.find((s) => s.id === b.target);
                            return (
                              <div key={b.id} className={styles.pBranchRow}>
                                <CornerDownRight
                                  size={12}
                                  strokeWidth={2.25}
                                  className={styles.pBranchIcon}
                                  aria-hidden="true"
                                />
                                <span className={styles.pBranchLabel}>{b.label}</span>
                                {targetOrder === undefined || !target ? (
                                  <span className={styles.pBranchPill}>
                                    <Flag size={10} strokeWidth={2.5} aria-hidden="true" />
                                    Ends procedure
                                  </span>
                                ) : (
                                  /* Clicking the pill follows the branch:
                                     scrolls to that step in this preview and
                                     flashes it, as the reader surfaces do. */
                                  <button
                                    type="button"
                                    className={`${styles.pBranchPill} ${styles.pBranchPillJump}`}
                                    onClick={() => jumpToStep(target.id)}
                                    aria-label={`Go to step ${targetOrder}`}
                                    title={`Go to step ${targetOrder}`}
                                  >
                                    <span className={styles.pBranchNum}>{targetOrder}</span>
                                    <span className={styles.pBranchPillText}>
                                      {shortTitle(target, targetOrder)}
                                    </span>
                                  </button>
                                )}
                              </div>
                            );
                          })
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

      <div className={styles.previewSection}>
        <p className={styles.previewSectionLabel}>Roles</p>
        {roles.length === 0 ? (
          <p className={styles.previewEmpty}>No roles yet.</p>
        ) : (
          <div className={styles.pRolesRow}>
            {roles.map((r) => (
              <span key={r} className={styles.pRoleChip}>
                {r}
              </span>
            ))}
          </div>
        )}
      </div>

      {namedDefinitions.length > 0 && (
        <div className={styles.previewSection}>
          <p className={styles.previewSectionLabel}>Definitions</p>
          <dl className={styles.pDefinitionList}>
            {namedDefinitions.map((d) => (
              <div key={d.id} className={styles.pDefinitionRow}>
                <dt className={styles.pDefinitionTerm}>{d.term}</dt>
                <dd className={styles.pDefinitionText}>{d.definition}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {(owner.trim() || reviewCadence) && (
        <div className={styles.previewSection}>
          <p className={styles.previewSectionLabel}>Owner and review</p>
          <p className={styles.previewText}>
            {[
              owner.trim() ? `Owned by the ${owner.trim()}` : null,
              reviewCadence ? `reviewed ${reviewCadence.toLowerCase()}` : null,
            ]
              .filter(Boolean)
              .join(", ")}
            .
          </p>
        </div>
      )}
    </div>
  );
}
