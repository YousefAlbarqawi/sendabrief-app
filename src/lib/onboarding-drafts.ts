import type { SopDraft } from "@/features/sop-generator/types";
import type { SopGenerationProgress } from "@/lib/sop-stream";
import PREBUILT from "@/lib/onboarding-drafts.generated.json";

/**
 * Finished SOPs for onboarding's suggested processes.
 *
 * Tapping a suggestion used to send a one-line prompt to the model and make
 * someone wait ~35 seconds, every time, for the same handful of procedures.
 * These are those same procedures, generated once by
 * /api/dev/onboarding-drafts from the identical prompt and department
 * context the live flow would have sent, and replayed since. Not written by
 * hand and not the marketing template converted: real model output, so what a
 * visitor gets is what they would have got.
 *
 * Server-side only. The file is a few hundred KB of finished procedures and
 * has no business in a client bundle; /api/sops/template is what the browser
 * talks to.
 */

/** Where the generator writes, relative to the repository root. */
export const PREBUILT_DRAFTS_PATH = "src/lib/onboarding-drafts.generated.json";

/**
 * The same process reads differently to Finance and to IT, because the
 * department is part of the generation context and decides the role names in
 * the steps. So a draft is keyed by both.
 */
export function prebuiltKey(slug: string, department?: string): string {
  return `${slug}::${department ?? ""}`;
}

const DRAFTS = PREBUILT as Record<string, SopDraft>;

/**
 * The pre-generated draft for a suggestion, or null when there isn't one.
 *
 * Falls back to the same slug generated without a department before giving
 * up: a new role added to `ROLE_META` before the drafts are rebuilt should
 * cost the visitor a slightly less tailored procedure, not an error.
 */
export function getPrebuiltDraft(slug: string, department?: string): SopDraft | null {
  return DRAFTS[prebuiltKey(slug, department)] ?? DRAFTS[prebuiltKey(slug)] ?? null;
}

/**
 * How fast a pre-built procedure lays itself out.
 *
 * The data is already on the server, so this is a presentation choice, not a
 * wait. At 70ms a step the whole thing finished in 1.3 seconds, which read as
 * the editor simply appearing with a document already in it: nobody saw it
 * being built, which is the entire point of doing it this way. At these
 * numbers a typical 14-step procedure takes about four seconds, still an
 * order of magnitude faster than the ~35 second generation it replaces. The
 * header gets a longer beat of its own so the title and trigger register
 * before the list starts moving.
 */
export const TEMPLATE_HEADER_PAUSE_MS = 420;
export const TEMPLATE_STEP_INTERVAL_MS = 260;

/**
 * The draft broken into the frames the streaming preview renders, so a
 * pre-built procedure assembles on screen the way a live generation does.
 *
 * This is the one place in the app that produces progress frames with no
 * model behind them, and it does not pretend otherwise: the preview labels
 * this path as a template being opened, and it lays out in about four seconds
 * rather than imitating a generation's pace. The point is that the two paths
 * are one product, not that a visitor cannot tell which they took.
 */
export function draftProgressFrames(draft: SopDraft): SopGenerationProgress[] {
  const orderById = new Map(draft.steps.map((s) => [s.id, s.order]));

  const head = {
    title: draft.title,
    description: draft.notes,
    trigger: draft.trigger,
    definitions: draft.definitions,
  };

  const steps = draft.steps.map((s) => ({
    order: s.order,
    text: s.text,
    type: s.type,
    due: s.sla ?? null,
    richText: s.richText ?? null,
    branches: s.branches?.map((b) => ({
      label: b.label,
      targetOrder: b.targetStepId ? orderById.get(b.targetStepId) ?? null : null,
    })),
  }));

  // Title first, then the steps one at a time: the header fills in before the
  // list starts, exactly as a generation arrives.
  return [
    { ...head, steps: [] },
    ...steps.map((_, i) => ({ ...head, steps: steps.slice(0, i + 1) })),
  ];
}
