import { describe, it, expect } from "vitest";
import { toSopSteps } from "./sop-step-parsing";

/**
 * The ordering cases here are taken from a real generation: asked for a
 * process with two terminal branches, the model emitted the final "end" step
 * (order 12) into the array before the step numbered 11.
 */
describe("toSopSteps", () => {
  it("returns steps in the model's declared order, not array order", () => {
    const steps = toSopSteps([
      { order: 1, text: "First" },
      { order: 3, text: "Third" },
      { order: 2, text: "Second" },
    ]);

    expect(steps.map((s) => s.order)).toEqual([1, 2, 3]);
    expect(steps.map((s) => s.text)).toEqual(["First", "Second", "Third"]);
  });

  it("resolves a branch to the right step after reordering", () => {
    const steps = toSopSteps([
      { order: 1, type: "decision", text: "Approved?", branches: [
        { label: "Yes", targetOrder: 3 },
        { label: "No", targetOrder: 2 },
      ] },
      { order: 3, type: "end", text: "Done" },
      { order: 2, type: "end", text: "Rejected" },
    ]);

    const byOrder = new Map(steps.map((s) => [s.order, s]));
    const branches = byOrder.get(1)?.branches ?? [];
    expect(branches[0].targetStepId).toBe(byOrder.get(3)?.id);
    expect(branches[1].targetStepId).toBe(byOrder.get(2)?.id);
  });

  it("sinks steps with no usable order to the end, keeping the rest intact", () => {
    const steps = toSopSteps([
      // The model occasionally omits `order` on a step it appends late.
      { text: "Orphan" } as never,
      { order: 2, text: "Second" },
      { order: 1, text: "First" },
    ]);

    expect(steps.map((s) => s.text)).toEqual(["First", "Second", "Orphan"]);
  });

  it("keeps arrival order for steps sharing an order number", () => {
    const steps = toSopSteps([
      { order: 1, text: "A" },
      { order: 1, text: "B" },
      { order: 2, text: "C" },
    ]);

    expect(steps.map((s) => s.text)).toEqual(["A", "B", "C"]);
  });
});
