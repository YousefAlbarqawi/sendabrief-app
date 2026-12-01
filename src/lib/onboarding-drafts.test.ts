import { describe, it, expect } from "vitest";
import { draftProgressFrames, prebuiltKey } from "./onboarding-drafts";
import type { SopDraft } from "@/features/sop-generator/types";

const DRAFT: SopDraft = {
  title: "Client Onboarding Process, Operations",
  trigger: "When a client returns a signed contract",
  notes: "How Operations takes a signed client to first delivery.",
  roles: ["Account Manager", "Finance"],
  definitions: [{ term: "SOW", definition: "Statement of Work" }],
  inputType: "text",
  rawContent: "",
  steps: [
    { id: "a", order: 1, type: "step", text: "Account Manager files the contract", sla: "Same day" },
    {
      id: "b",
      order: 2,
      type: "decision",
      text: "Is the scope confirmed in writing?",
      richText: "<p>Check the signed <strong>SOW</strong>.</p>",
      branches: [
        { id: "b1", label: "Yes", targetStepId: "c" },
        { id: "b2", label: "No", targetStepId: null },
      ],
    },
    { id: "c", order: 3, type: "end", text: "Kickoff booked and the file is open" },
  ],
};

describe("prebuiltKey", () => {
  it("separates the same process generated for different departments", () => {
    expect(prebuiltKey("month-end-close", "Finance")).not.toBe(
      prebuiltKey("month-end-close", "IT")
    );
  });

  it("treats a missing department as its own key", () => {
    expect(prebuiltKey("month-end-close")).toBe("month-end-close::");
  });
});

describe("draftProgressFrames", () => {
  const frames = draftProgressFrames(DRAFT);

  it("opens with the header and no steps, then adds one step per frame", () => {
    expect(frames).toHaveLength(DRAFT.steps.length + 1);
    expect(frames[0].steps).toEqual([]);
    expect(frames[0].title).toBe(DRAFT.title);
    expect(frames.map((f) => f.steps.length)).toEqual([0, 1, 2, 3]);
  });

  it("carries the header on every frame, so nothing blanks mid-assembly", () => {
    for (const frame of frames) {
      expect(frame.title).toBe(DRAFT.title);
      expect(frame.trigger).toBe(DRAFT.trigger);
      expect(frame.description).toBe(DRAFT.notes);
      expect(frame.definitions).toEqual(DRAFT.definitions);
    }
  });

  it("maps step fields onto the preview's shape", () => {
    const [first] = frames[frames.length - 1].steps;
    expect(first).toMatchObject({ order: 1, text: DRAFT.steps[0].text, due: "Same day" });

    const decision = frames[frames.length - 1].steps[1];
    expect(decision.type).toBe("decision");
    expect(decision.richText).toContain("<strong>SOW</strong>");
  });

  it("resolves branch targets back to step numbers the preview can name", () => {
    const decision = frames[frames.length - 1].steps[1];
    // "Yes" points at step 3; "No" ends the procedure.
    expect(decision.branches).toEqual([
      { label: "Yes", targetOrder: 3 },
      { label: "No", targetOrder: null },
    ]);
  });
});
