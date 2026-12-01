/**
 * The state machine behind running a SOP as a guided walkthrough.
 *
 * A saved procedure is stored as a flat, ordered array, but it is read as a
 * graph: a plain step falls through to the next one in order, a decision step
 * jumps to whichever step its chosen answer points at, and an end step stops
 * the run. This module answers "given where the reader is and what they just
 * answered, where do they go next" and nothing else - no React, no browser
 * APIs, so it is unit-testable and safe to import anywhere.
 *
 * A step can legitimately be visited more than once (a decision branch may
 * loop back to itself, e.g. "no response yet - chase again"), so a stop is
 * identified by `visitId` rather than by step index.
 */

import type { SopStep } from "@/types/supabase";
import { stepType } from "@/features/sop-generator/lib/step-flow";

/** The answer a reader picked on a decision step they've moved past. */
export type WalkAnswer = {
  branchId: string;
  label: string;
};

/** One step as reached during a run. */
export type WalkStop = {
  /** Position in the steps array this stop is showing. */
  index: number;
  /** Unique per visit, so a looped-back step doesn't collide with itself. */
  visitId: string;
  /** The answer given here: on a stop behind you, the one that led onward; on
   *  the step you're still on, the one that sent you round again. */
  answer: WalkAnswer | null;
  /** How many times an answer has sent this step back to itself. */
  repeats: number;
};

export type WalkState = {
  /** Every stop reached so far, oldest first. While the run is unfinished the
   *  last entry is the step the reader is currently on. */
  trail: WalkStop[];
  /** True once the path hit an end step, a branch that ends the procedure, or
   *  ran off the end of the array. */
  finished: boolean;
};

function makeStop(index: number, trailLength: number): WalkStop {
  return { index, visitId: `${index}-${trailLength}`, answer: null, repeats: 0 };
}

export function startWalk(steps: ReadonlyArray<SopStep>): WalkState {
  if (steps.length === 0) return { trail: [], finished: true };
  return { trail: [makeStop(0, 0)], finished: false };
}

/** The step the reader is on, or null when the run is over or empty. */
export function currentStop(state: WalkState): WalkStop | null {
  if (state.finished) return null;
  return state.trail[state.trail.length - 1] ?? null;
}

/** Stops the reader has finished with - the trail minus the current step. */
export function completedStops(state: WalkState): WalkStop[] {
  return state.finished ? state.trail : state.trail.slice(0, -1);
}

/**
 * Move on from the current step.
 *
 * `branchId` is required on a decision step that has branches, and ignored
 * everywhere else. Passing an unknown branch id is a no-op rather than an
 * error: the reader simply hasn't answered yet.
 */
export function advanceWalk(
  steps: ReadonlyArray<SopStep>,
  state: WalkState,
  branchId?: string
): WalkState {
  if (state.finished) return state;
  const current = state.trail[state.trail.length - 1];
  if (!current) return { trail: state.trail, finished: true };

  const step = steps[current.index];
  if (!step) return { trail: state.trail, finished: true };

  const type = stepType(step);
  const branches = step.branches ?? [];

  // A decision with no answers configured can't ask anything, so it behaves
  // like a plain step rather than trapping the reader on a dead end.
  if (type === "decision" && branches.length > 0) {
    const branch = branches.find((b) => b.id === branchId);
    if (!branch) return state;

    const answer: WalkAnswer = {
      branchId: branch.id,
      label: branch.label.trim() || "Untitled answer",
    };
    const trail = [...state.trail.slice(0, -1), { ...current, answer }];

    // Both an explicit "ends the procedure" and a branch pointing at a step
    // that no longer exists end the run - a reader shouldn't be shown a
    // data-integrity problem, only authors editing the SOP should.
    const targetIndex =
      branch.targetStepId === null ? -1 : steps.findIndex((s) => s.id === branch.targetStepId);
    if (targetIndex === -1) return { trail, finished: true };

    // An answer that points back at its own step is a wait-and-retry loop
    // ("no response yet - chase them again"), not progress. The reader stays
    // on this step rather than checking it off and being handed an identical
    // copy of it.
    if (targetIndex === current.index) {
      const repeated: WalkStop = { ...current, answer, repeats: current.repeats + 1 };
      return { trail: [...state.trail.slice(0, -1), repeated], finished: false };
    }

    return { trail: [...trail, makeStop(targetIndex, trail.length)], finished: false };
  }

  if (type === "end") return { trail: state.trail, finished: true };

  const nextIndex = current.index + 1;
  if (nextIndex >= steps.length) return { trail: state.trail, finished: true };
  return {
    trail: [...state.trail, makeStop(nextIndex, state.trail.length)],
    finished: false,
  };
}

function clearLastAnswer(trail: WalkStop[]): WalkStop[] {
  if (trail.length === 0) return trail;
  const last = trail[trail.length - 1];
  if (!last.answer) return trail;
  return [...trail.slice(0, -1), { ...last, answer: null }];
}

/** Undo the last move: back to the previous step, or back into the last step
 *  of a run that just finished. The answer that led here is cleared so the
 *  decision can be answered differently. */
export function stepBackWalk(state: WalkState): WalkState {
  if (state.finished) {
    return { trail: clearLastAnswer(state.trail), finished: false };
  }
  // Always lands on a different step, laps of a loop included: a "back" that
  // leaves the reader on the step they pressed it from reads as broken, so
  // the whole stop is dropped rather than one repeat of it.
  if (state.trail.length <= 1) {
    const only = state.trail[0];
    if (!only || (only.answer === null && only.repeats === 0)) return state;
    return { trail: [{ ...only, answer: null, repeats: 0 }], finished: false };
  }
  return { trail: clearLastAnswer(state.trail.slice(0, -1)), finished: false };
}

/** How many steps the reader has actually completed on their path. */
export function completedCount(state: WalkState): number {
  return completedStops(state).length;
}
