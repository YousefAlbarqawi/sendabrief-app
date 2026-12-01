import { describe, it, expect } from "vitest";
import type { SopStep } from "@/types/supabase";
import {
  startWalk,
  advanceWalk,
  stepBackWalk,
  completedCount,
  completedStops,
  currentStop,
  type WalkState,
  type WalkStop,
} from "./walkthrough";

/**
 * Modelled on a real branching SOP: an age check that can end the run early,
 * an amount check that skips a step, an approval decision with two outcomes,
 * and a confirmation loop that points back at itself.
 */
const steps: SopStep[] = [
  { id: "s1", order: 1, type: "step", text: "Open the ticket" },
  {
    id: "s2",
    order: 2,
    type: "decision",
    text: "Is the order under 30 days old?",
    branches: [
      { id: "b-young", label: "Yes, under 30 days", targetStepId: "s4" },
      { id: "b-old", label: "No, 30 days or older", targetStepId: "s3" },
    ],
  },
  { id: "s3", order: 3, type: "end", text: "Tell the customer it is out of window" },
  {
    id: "s4",
    order: 4,
    type: "decision",
    text: "Is the refund under $100?",
    branches: [
      { id: "b-small", label: "Yes, under $100", targetStepId: "s6" },
      { id: "b-large", label: "No, $100 or over", targetStepId: "s5" },
    ],
  },
  { id: "s5", order: 5, type: "step", text: "Send it to Finance for approval" },
  {
    id: "s6",
    order: 6,
    type: "decision",
    text: "Approved?",
    branches: [
      { id: "b-yes", label: "Approved", targetStepId: "s7" },
      { id: "b-no", label: "Rejected", targetStepId: "s9" },
    ],
  },
  { id: "s7", order: 7, type: "step", text: "Process the refund" },
  {
    id: "s8",
    order: 8,
    type: "decision",
    text: "Customer confirmed receipt?",
    branches: [
      { id: "b-confirmed", label: "Yes", targetStepId: null },
      { id: "b-waiting", label: "No response yet", targetStepId: "s8" },
    ],
  },
  { id: "s9", order: 9, type: "step", text: "Explain the rejection" },
];

function orders(state: WalkState): number[] {
  return state.trail.map((stop) => steps[stop.index].order);
}

/** A run parked on step 8, the decision whose "no response yet" answer points
 *  back at step 8 itself. */
function onWaitDecision(): WalkStop {
  return { index: 7, visitId: "7-0", answer: null, repeats: 0 };
}

describe("walkthrough", () => {
  it("starts on the first step", () => {
    const state = startWalk(steps);
    expect(orders(state)).toEqual([1]);
    expect(state.finished).toBe(false);
    expect(currentStop(state)?.index).toBe(0);
    expect(completedCount(state)).toBe(0);
  });

  it("falls through to the next step in order on a plain step", () => {
    const state = advanceWalk(steps, startWalk(steps));
    expect(orders(state)).toEqual([1, 2]);
  });

  it("follows the branch the reader picked, skipping steps in between", () => {
    let state = advanceWalk(steps, startWalk(steps)); // on the age decision
    state = advanceWalk(steps, state, "b-young");
    state = advanceWalk(steps, state, "b-small"); // skips step 5
    expect(orders(state)).toEqual([1, 2, 4, 6]);
    expect(state.finished).toBe(false);
  });

  it("records which answer was given on the step it was given on", () => {
    let state = advanceWalk(steps, startWalk(steps));
    state = advanceWalk(steps, state, "b-old");
    expect(completedStops(state)[1].answer).toEqual({
      branchId: "b-old",
      label: "No, 30 days or older",
    });
  });

  it("ends the run on an end step", () => {
    let state = advanceWalk(steps, startWalk(steps));
    state = advanceWalk(steps, state, "b-old"); // lands on the end step
    expect(state.finished).toBe(false);
    state = advanceWalk(steps, state);
    expect(state.finished).toBe(true);
    expect(orders(state)).toEqual([1, 2, 3]);
    expect(completedCount(state)).toBe(3);
    expect(currentStop(state)).toBeNull();
  });

  it("ends the run on a branch that ends the procedure", () => {
    let state: WalkState = { trail: [onWaitDecision()], finished: false };
    state = advanceWalk(steps, state, "b-confirmed");
    expect(state.finished).toBe(true);
    expect(completedCount(state)).toBe(1);
  });

  it("ends the run when a branch points at a step that no longer exists", () => {
    const orphaned: SopStep[] = [
      {
        id: "only",
        order: 1,
        type: "decision",
        text: "Pick",
        branches: [{ id: "b", label: "Gone", targetStepId: "deleted" }],
      },
    ];
    const state = advanceWalk(orphaned, startWalk(orphaned), "b");
    expect(state.finished).toBe(true);
  });

  it("stays on the step when an answer loops back to that same step", () => {
    let state: WalkState = { trail: [onWaitDecision()], finished: false };
    state = advanceWalk(steps, state, "b-waiting");
    // One stop, not a checked-off step plus an identical copy of it.
    expect(orders(state)).toEqual([8]);
    expect(state.trail[0].repeats).toBe(1);
    expect(state.trail[0].answer?.label).toBe("No response yet");
    expect(completedCount(state)).toBe(0);
    expect(currentStop(state)?.index).toBe(7);

    state = advanceWalk(steps, state, "b-waiting");
    expect(state.trail[0].repeats).toBe(2);
    expect(orders(state)).toEqual([8]);

    // The loop is still escapable: the other answer moves on as normal.
    state = advanceWalk(steps, state, "b-confirmed");
    expect(state.finished).toBe(true);
    expect(completedCount(state)).toBe(1);
  });

  it("leaves a repeated step on the way back rather than rewinding a lap", () => {
    let state = advanceWalk(steps, startWalk(steps)); // step 2
    state = advanceWalk(steps, state, "b-young"); // step 4
    state = advanceWalk(steps, state, "b-small"); // step 6
    state = advanceWalk(steps, state, "b-yes"); // step 7
    state = advanceWalk(steps, state); // step 8, the looping decision
    state = advanceWalk(steps, state, "b-waiting");
    state = advanceWalk(steps, state, "b-waiting");
    expect(currentStop(state)?.repeats).toBe(2);

    state = stepBackWalk(state);
    expect(orders(state)).toEqual([1, 2, 4, 6, 7]);
    expect(currentStop(state)?.index).toBe(6);
  });

  it("clears a lone repeated step instead of doing nothing", () => {
    let state: WalkState = { trail: [onWaitDecision()], finished: false };
    state = advanceWalk(steps, state, "b-waiting");
    state = stepBackWalk(state);
    expect(state.trail[0].repeats).toBe(0);
    expect(state.trail[0].answer).toBeNull();
  });

  it("ignores an unknown or missing answer on a decision step", () => {
    const onDecision = advanceWalk(steps, startWalk(steps));
    expect(advanceWalk(steps, onDecision)).toBe(onDecision);
    expect(advanceWalk(steps, onDecision, "nope")).toBe(onDecision);
  });

  it("treats a decision with no answers configured as a plain step", () => {
    const noBranches: SopStep[] = [
      { id: "a", order: 1, type: "decision", text: "Unfinished question", branches: [] },
      { id: "b", order: 2, type: "step", text: "Next" },
    ];
    const state = advanceWalk(noBranches, startWalk(noBranches));
    expect(state.trail.map((s) => noBranches[s.index].order)).toEqual([1, 2]);
  });

  it("ends the run after the last step of the array", () => {
    const twoSteps: SopStep[] = [
      { id: "a", order: 1, type: "step", text: "One" },
      { id: "b", order: 2, type: "step", text: "Two" },
    ];
    let state = advanceWalk(twoSteps, startWalk(twoSteps));
    state = advanceWalk(twoSteps, state);
    expect(state.finished).toBe(true);
    expect(completedCount(state)).toBe(2);
  });

  it("steps back into the previous step and clears the answer that led there", () => {
    let state = advanceWalk(steps, startWalk(steps));
    state = advanceWalk(steps, state, "b-young");
    state = stepBackWalk(state);
    expect(orders(state)).toEqual([1, 2]);
    expect(currentStop(state)?.answer).toBeNull();
  });

  it("steps back into the last step of a finished run rather than off it", () => {
    let state = advanceWalk(steps, startWalk(steps));
    state = advanceWalk(steps, state, "b-old");
    state = advanceWalk(steps, state); // finishes on the end step
    state = stepBackWalk(state);
    expect(state.finished).toBe(false);
    expect(orders(state)).toEqual([1, 2, 3]);
  });

  it("will not step back off the first step", () => {
    const state = startWalk(steps);
    expect(stepBackWalk(state)).toBe(state);
  });

  it("treats a SOP with no steps as already finished", () => {
    const state = startWalk([]);
    expect(state.finished).toBe(true);
    expect(state.trail).toEqual([]);
    expect(advanceWalk([], state)).toBe(state);
  });
});
