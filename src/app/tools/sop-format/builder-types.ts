/**
 * Shape of a procedure inside the free SOP format builder.
 *
 * Deliberately a thin mirror of `SopStep` in `src/types/supabase.ts`: the same
 * three step kinds, the same "branch targets a step by stable id, null ends the
 * procedure" rule, the same optional per-step timing. The tool builds the same
 * document the product does, so anyone who starts here and signs up later finds
 * the editor they already used. Kept as its own type rather than reusing
 * `SopStep` because the builder holds every field as a string (no nulls, no
 * optionals) which is what uncontrolled-to-controlled input state needs.
 */

/** Matches `SopStepType`. */
export type StepKind = "step" | "decision" | "end";

/** Branch target sentinel for "this answer ends the procedure", mirroring
 *  `targetStepId: null` on a real step. */
export const ENDS = "__end__";

export interface Branch {
  id: string;
  label: string;
  /** A step id, or ENDS. */
  target: string;
}

export interface Step {
  id: string;
  kind: StepKind;
  /** The step title. Subject-first for an action, a question for a decision,
   *  an outcome for an ending, exactly as the generator is instructed to
   *  write them. */
  text: string;
  /** Free-text timing, e.g. "Within 24 hours". Empty when none applies. */
  sla: string;
  /** Everything about this step beyond its title. */
  details: string;
  branches: Branch[];
}

/** The two files the tool can produce, both from the product's own export
 *  builders. */
export type ExportFormat = "docx" | "pdf";

export interface Definition {
  id: string;
  term: string;
  definition: string;
}

let seq = 0;
export function uid(prefix: string): string {
  seq += 1;
  return `${prefix}${seq}`;
}

export function emptyStep(kind: StepKind): Step {
  return {
    id: uid("s"),
    kind,
    text: "",
    sla: "",
    details: "",
    // A decision with no answers is not a decision, so it starts with one.
    branches: kind === "decision" ? [{ id: uid("b"), label: "", target: ENDS }] : [],
  };
}

export function emptyDefinition(): Definition {
  return { id: uid("d"), term: "", definition: "" };
}

/** The generator's own phrasing rules, surfaced as placeholder text. */
export function stepPlaceholder(kind: StepKind): string {
  switch (kind) {
    case "decision":
      return "What is being decided? e.g. “Was the invoice approved?”";
    case "end":
      return "How does the procedure end? e.g. “Invoice paid and filed”";
    default:
      return "[Role] [verb] [object], e.g. “Accounts Payable records the invoice in Xero”";
  }
}

export const STEP_KIND_LABEL: Record<StepKind, string> = {
  step: "Step",
  decision: "Decision",
  end: "End step",
};

/** Mirrors `stepDisplayTitle` for untitled steps. */
export function displayTitle(step: Step, order: number): string {
  const trimmed = step.text.trim();
  if (trimmed) return trimmed;
  return step.kind === "decision" ? `Step ${order}: untitled question` : `Step ${order}`;
}

/** Short form used inside a branch target pill and the target dropdown. */
export function shortTitle(step: Step, order: number): string {
  const text = displayTitle(step, order);
  return text.length > 48 ? `${text.slice(0, 47)}…` : text;
}
