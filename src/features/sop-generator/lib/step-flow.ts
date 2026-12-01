/**
 * Pure helpers for reading branching structure off a SopStep[] array.
 * Shared by every place that renders a saved procedure — the editor's
 * live flowchart, the client portal, and the public share page — so
 * "what does this decision step lead to" is answered identically
 * everywhere. No browser/server-only APIs: safe to import from React
 * Server Components as well as client components.
 */

import type { SopStep } from "@/types/supabase";

export function stepType(step: SopStep): "step" | "decision" | "end" {
  return step.type ?? "step";
}

export function stepDisplayTitle(step: SopStep): string {
  const trimmed = step.text.trim();
  if (trimmed) return trimmed;
  return stepType(step) === "decision" ? `Step ${step.order}: untitled question` : `Step ${step.order}`;
}

/** True if a branch's targetStepId doesn't match any step currently in
 *  the array (e.g. that step was deleted after the branch was created). */
export function isDanglingTarget(
  steps: ReadonlyArray<SopStep>,
  targetStepId: string | null
): boolean {
  if (targetStepId === null) return false;
  return !steps.some((s) => s.id === targetStepId);
}

/** Human-readable description of where a branch leads, for read-only
 *  surfaces (client portal, share page). Dangling references are
 *  described the same as an explicit end — a reader shouldn't see an
 *  internal data-integrity warning, only authors editing the SOP should. */
export function describeBranchTarget(
  steps: ReadonlyArray<SopStep>,
  targetStepId: string | null
): string {
  if (targetStepId === null) return "Ends the procedure";
  const target = steps.find((s) => s.id === targetStepId);
  if (!target) return "Ends the procedure";
  return `Go to step ${target.order}: ${stepDisplayTitle(target)}`;
}
