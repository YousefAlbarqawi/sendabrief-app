"use client";

/**
 * Auto-generated, read-only preview of a procedure's flow — always
 * derived from `steps`, never independently positioned or dragged.
 *
 * Deliberate scope choice: this renders steps in their authored order as
 * a single vertical track, with each decision step's answers annotated
 * with a text description of where they lead ("Approved → Step 5").
 * It does not attempt full graph layout (re-positioning nodes so every
 * branch arrow is spatially accurate, à la a general diagramming tool) —
 * for a procedure editor that's a large, separate piece of engineering
 * (effectively a layout-solver + pan/zoom canvas) for a payoff this
 * scoped version already delivers: seeing the branch structure and
 * exactly which step each answer jumps to. Worth revisiting if branching
 * procedures turn out to have deep/tangled jump patterns in practice
 * where "next in the list" order stops being a useful default reading
 * order — flagged here rather than silently built either way.
 */

import { AlertTriangle, CornerDownRight, Flag, GitBranch } from "lucide-react";
import { stepDisplayTitle, stepType, isDanglingTarget } from "@/features/sop-generator/lib/step-flow";
import { useStepJump } from "@/features/sop-generator/hooks/useStepJump";
import type { SopStep } from "@/types/supabase";
import styles from "@/features/sop-detail/components/SopDetail.module.css";

interface StepFlowchartProps {
  steps: SopStep[];
}

export default function StepFlowchart({ steps }: StepFlowchartProps): JSX.Element {
  // Same follow-the-branch behaviour as the step list this panel sits above:
  // a target pill scrolls to that node and flashes it. Confined to the
  // flowchart, which is where the reader is looking when they click it.
  const { registerStepNode, jumpToStep, isFlashed } = useStepJump();

  return (
    <div className={styles.flowchart} aria-label="Procedure flow preview">
      {steps.map((step, i) => {
        const type = stepType(step);
        const isLast = i === steps.length - 1;
        const key = step.id ?? `idx-${i}`;
        return (
          <div
            key={key}
            ref={(node) => {
              registerStepNode(key, node);
            }}
            className={`${styles.flowNode}${isFlashed(key) ? ` ${styles.stepItemFlash}` : ""}`}
          >
            <div className={styles.flowTrack}>
              <span
                className={`${styles.flowNodeCircle} ${
                  type === "decision"
                    ? styles.flowNodeCircleDecision
                    : type === "end"
                      ? styles.flowNodeCircleEnd
                      : ""
                }`}
                aria-hidden="true"
              >
                {/* Hovering swaps the type icon for the step's number, which
                    is what the branch pills below name ("Step 7"). */}
                {type === "decision" || type === "end" ? (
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
              {!isLast && <span className={styles.flowConnector} aria-hidden="true" />}
            </div>

            <div className={`${styles.flowNodeContent}${isLast ? ` ${styles.flowNodeContentLast}` : ""}`}>
              <div
                className={`${styles.flowNodeBox} ${
                  type === "decision"
                    ? styles.flowNodeDecision
                    : type === "end"
                      ? styles.flowNodeEnd
                      : ""
                }`}
              >
                <span className={styles.flowNodeTitle}>{stepDisplayTitle(step)}</span>
              </div>

              {type === "decision" && (
                <div className={styles.flowBranchList}>
                  {(step.branches ?? []).map((branch) => {
                    const dangling = isDanglingTarget(steps, branch.targetStepId);
                    const target = steps.find((s) => s.id === branch.targetStepId);
                    return (
                      <div key={branch.id} className={styles.flowBranchRow}>
                        <CornerDownRight size={12} strokeWidth={2.25} className={styles.flowBranchIcon} aria-hidden="true" />
                        <span className={styles.flowBranchLabel}>
                          {branch.label.trim() || "Untitled answer"}
                        </span>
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
                          <button
                            type="button"
                            className={`${styles.flowBranchTargetPill} ${styles.flowBranchTargetJump}`}
                            onClick={() =>
                              jumpToStep(target ? (target.id ?? `idx-${steps.indexOf(target)}`) : null)
                            }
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
                  {(step.branches ?? []).length === 0 && (
                    <p className={styles.flowBranchEmpty}>No answers added yet</p>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
