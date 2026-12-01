import type { SopStep } from "@/types/supabase";

/** A screen recording captures clicks, not an explicit "this is where the
 *  process finishes" signal — so the last captured step is always marked as
 *  the SOP's end step. */
export function markLastStepAsEnd(steps: SopStep[]): SopStep[] {
  if (steps.length === 0) return steps;
  return steps.map((step, i) => (i === steps.length - 1 ? { ...step, type: "end" } : step));
}
