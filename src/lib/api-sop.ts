/**
 * Shared helpers for the /api/v1/sops* routes — kept out of the route files
 * so the "what a SOP looks like over the API" logic lives in one place and
 * can't quietly fall out of sync with the schema again (see api-sop-select,
 * step sanitizing).
 */

import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Database,
  InputType,
  ReviewCadence,
  SopDefinition,
  SopStep,
  SopStepBranch,
  SopStepType,
} from "@/types/supabase";
import { richTextRestatesStepText } from "@/lib/redundant-rich-text";

/** Every `sops` column an API caller should see, except `workspace_id`
 *  (implicit — scoped by the API key). Keep in sync with the `sops` Row
 *  type in @/types/supabase. */
// A single string literal (not built via `+`) so Supabase's `.select()`
// overloads can infer the exact row shape from it - concatenating pieces
// widens the type to `string` and the query loses type inference entirely.
export const SOP_API_SELECT =
  `id, title, trigger, steps, roles, notes, definitions, input_type, created_at, updated_at, verified_at, share_token, content_version, unattached_media, folder_id, review_cadence, assigned_verifier_id, review_due_at, require_review`;

/** Shape returned by a `.select(SOP_API_SELECT)` query — mirrors the `sops`
 *  Row type minus `workspace_id`. */
export interface SopApiRow {
  id: string;
  title: string;
  trigger: string | null;
  steps: SopStep[];
  roles: string[];
  notes: string | null;
  definitions: SopDefinition[];
  input_type: InputType;
  created_at: string;
  updated_at: string;
  verified_at: string;
  share_token: string | null;
  content_version: number;
  unattached_media: string[];
  folder_id: string | null;
  review_cadence: ReviewCadence;
  assigned_verifier_id: string | null;
  review_due_at: string | null;
  require_review: boolean;
}

export type SopTagSummary = { id: string; name: string };

/**
 * Translates a raw `sops` row into the API's public JSON shape: the
 * column is named `notes` in the database (and in internal types like
 * SopDraft) for historical reasons, but the product has called this field
 * "description" everywhere else for a long time (the dashboard editor's
 * label, the manual-entry form) — the API is the one place that hadn't
 * caught up, so it's renamed here rather than in the schema itself.
 */
export function toApiSop(
  row: SopApiRow,
  tags: SopTagSummary[]
): Omit<SopApiRow, "notes"> & { description: string | null; tags: SopTagSummary[] } {
  const { notes, ...rest } = row;
  return { ...rest, description: notes, tags };
}

/**
 * Batched tag lookup for one or more SOPs — same join pattern as
 * getTagsBySopId in src/app/actions/get-sops.ts, reused here so every v1
 * API response includes `tags` the same way the dashboard does.
 */
export async function getTagsForSopIds(
  admin: SupabaseClient<Database>,
  sopIds: string[]
): Promise<Map<string, SopTagSummary[]>> {
  const map = new Map<string, SopTagSummary[]>();
  if (sopIds.length === 0) return map;

  const { data: rows } = await admin
    .from("sop_tags")
    .select("sop_id, tags(id, name)")
    .in("sop_id", sopIds);

  for (const row of rows ?? []) {
    const tag = row.tags as unknown as SopTagSummary | null;
    if (!tag) continue;
    const list = map.get(row.sop_id) ?? [];
    list.push(tag);
    map.set(row.sop_id, list);
  }
  return map;
}

const STEP_TYPES: readonly SopStepType[] = ["step", "decision", "end"];

function sanitizeBranch(raw: unknown): SopStepBranch | null {
  if (typeof raw !== "object" || raw === null) return null;
  const b = raw as Record<string, unknown>;
  if (typeof b.label !== "string") return null;
  return {
    id: typeof b.id === "string" && b.id ? b.id : randomUUID(),
    label: b.label,
    targetStepId: typeof b.targetStepId === "string" ? b.targetStepId : null,
  };
}

export type ValidateStepsResult =
  | { steps: SopStep[]; error?: never }
  | { steps?: never; error: string };

/**
 * Validates and rebuilds the `steps` array for POST/PATCH bodies, preserving
 * the full SopStep shape (branches, richText, screenshots, SLA, etc.)
 * instead of collapsing every step down to `{order, text}` the way the old
 * inline `.map()` in the route files did. `order` is still recomputed from
 * array position; every other field is passed through when present and
 * shaped correctly, and silently dropped otherwise (better than a hard
 * validation error for API callers only sending the basics).
 */
export function validateAndSanitizeSteps(raw: unknown): ValidateStepsResult {
  if (!Array.isArray(raw) || raw.length === 0) {
    return { error: "`steps` must be a non-empty array." };
  }

  const steps: SopStep[] = [];
  for (let i = 0; i < raw.length; i++) {
    const s = raw[i];
    if (typeof s !== "object" || s === null) {
      return { error: `steps[${i}] must be an object.` };
    }
    const step = s as Record<string, unknown>;
    if (typeof step.text !== "string" || !step.text.trim()) {
      return { error: `steps[${i}].text is required and must be a non-empty string.` };
    }
    if (step.type !== undefined && !STEP_TYPES.includes(step.type as SopStepType)) {
      return { error: `steps[${i}].type must be one of: ${STEP_TYPES.join(", ")}.` };
    }

    const sanitized: SopStep = {
      id: typeof step.id === "string" && step.id ? step.id : randomUUID(),
      order: i + 1,
      text: step.text.trim(),
    };

    if (step.type !== undefined) sanitized.type = step.type as SopStepType;
    // A body that only repeats the step title would render instead of it,
    // so it is dropped rather than stored.
    if (typeof step.richText === "string" && !richTextRestatesStepText(step.richText, sanitized.text)) {
      sanitized.richText = step.richText;
    }

    if (Array.isArray(step.branches)) {
      const branches = step.branches
        .map(sanitizeBranch)
        .filter((b): b is SopStepBranch => b !== null);
      if (branches.length > 0) sanitized.branches = branches;
    }

    if (step.sla === null || typeof step.sla === "string") sanitized.sla = step.sla as string | null;
    if (typeof step.screenshotUrl === "string") sanitized.screenshotUrl = step.screenshotUrl;

    if (typeof step.annotationBox === "object" && step.annotationBox !== null) {
      const box = step.annotationBox as Record<string, unknown>;
      if (["x", "y", "width", "height"].every((k) => typeof box[k] === "number")) {
        sanitized.annotationBox = box as SopStep["annotationBox"];
      }
    }

    if (typeof step.narrationTranscript === "string") {
      sanitized.narrationTranscript = step.narrationTranscript;
    }

    if (typeof step.sourceDocRef === "object" && step.sourceDocRef !== null) {
      const ref = step.sourceDocRef as Record<string, unknown>;
      if (typeof ref.fileName === "string") {
        sanitized.sourceDocRef = {
          fileName: ref.fileName,
          ...(typeof ref.page === "number" ? { page: ref.page } : {}),
          ...(typeof ref.section === "string" ? { section: ref.section } : {}),
        };
      }
    }

    if (typeof step.extractedMediaUrl === "string") {
      sanitized.extractedMediaUrl = step.extractedMediaUrl;
    }

    steps.push(sanitized);
  }

  return { steps };
}
