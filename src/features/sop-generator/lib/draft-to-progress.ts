import type { SopDraft } from "@/features/sop-generator/types";
import type { SopGenerationProgress } from "@/lib/sop-stream";

/**
 * The finished draft, in the shape the live preview renders.
 *
 * A batch shows one tab per file, and a tab a viewer opens after its file
 * finished still has to show something. The last streamed progress isn't it:
 * emissions are throttled (see PROGRESS_INTERVAL_MS in sop-stream.ts) and the
 * definitions are written last, so the final partial is usually a few fields
 * short of the draft that actually landed. Converting the draft back gives
 * that tab the complete document, rendered by the same component that was
 * filling in a moment earlier.
 */
export function draftToProgress(draft: SopDraft): SopGenerationProgress {
  const orderByStepId = new Map(
    draft.steps.filter((step) => step.id).map((step) => [step.id as string, step.order])
  );

  return {
    title: draft.title,
    description: draft.notes,
    trigger: draft.trigger,
    definitions: draft.definitions,
    steps: draft.steps.map((step) => ({
      order: step.order,
      text: step.text,
      type: step.type,
      due: step.sla ?? null,
      richText: step.richText ?? null,
      branches: step.branches?.map((branch) => ({
        label: branch.label,
        targetOrder: branch.targetStepId ? orderByStepId.get(branch.targetStepId) ?? null : null,
      })),
    })),
  };
}
