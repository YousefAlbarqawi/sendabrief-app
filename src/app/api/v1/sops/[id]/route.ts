/**
 * GET    /api/v1/sops/:id - fetch a single SOP
 * PATCH  /api/v1/sops/:id - partial update (title, trigger, steps, roles, notes, ...)
 * DELETE /api/v1/sops/:id - delete a SOP
 *
 * Auth:  Authorization: Bearer <api-key>  (Sendabrief Pro only)
 * CORS:  open - any origin may call this endpoint
 */

import type { NextRequest } from "next/server";
import {
  validateApiKey,
  corsPreflightResponse,
  apiError,
  apiOk,
  rateLimitHeaders,
} from "@/lib/api-auth";
import { getAdminClient } from "@/lib/supabase/admin";
import { dispatchWebhookEvent } from "@/lib/webhooks";
import { applySopUpdate } from "@/lib/apply-sop-update";
import { SOP_API_SELECT, getTagsForSopIds, validateAndSanitizeSteps, toApiSop, type SopApiRow } from "@/lib/api-sop";
import { INPUT_TYPES, type SopDefinition, type Database } from "@/types/supabase";
import type { SopDraft } from "@/features/sop-generator/types";

type SopRow = Database["public"]["Tables"]["sops"]["Row"];

// ── CORS preflight ─────────────────────────────────────────────────────────

export function OPTIONS(): Response {
  return corsPreflightResponse();
}

// ── GET /api/v1/sops/:id ───────────────────────────────────────────────────

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const auth = await validateApiKey(req);
  if (auth.error || !auth.ctx) {
    return apiError(auth.error ?? "Unauthorized", auth.status ?? 401, auth.code ?? "INVALID_API_KEY");
  }
  const { workspaceId } = auth.ctx;
  const rl = rateLimitHeaders(auth.ctx);
  const { id } = await params;

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("sops")
    .select(SOP_API_SELECT)
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .single();

  if (error || !data) return apiError("SOP not found.", 404, "NOT_FOUND", rl);

  const tagsBySopId = await getTagsForSopIds(admin, [data.id]);

  return apiOk({ data: toApiSop(data as SopApiRow, tagsBySopId.get(data.id) ?? []) }, 200, rl);
}

// ── PATCH /api/v1/sops/:id ────────────────────────────────────────────────

interface PatchSopBody {
  title?:    string;
  trigger?:  string | null;
  steps?:    unknown;
  roles?:    string[];
  /** Called `notes` internally (see toApiSop in @/lib/api-sop) - the API's
   *  public field name matches what the product calls it everywhere else. */
  description?: string | null;
  definitions?: SopDefinition[];
  input_type?: string;
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const auth = await validateApiKey(req);
  if (auth.error || !auth.ctx) {
    return apiError(auth.error ?? "Unauthorized", auth.status ?? 401, auth.code ?? "INVALID_API_KEY");
  }
  const { workspaceId } = auth.ctx;
  const rl = rateLimitHeaders(auth.ctx);
  const { id } = await params;

  const admin = getAdminClient();

  const { data: current, error: fetchError } = await admin
    .from("sops")
    .select("*")
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .single<SopRow>();

  if (fetchError || !current) return apiError("SOP not found.", 404, "NOT_FOUND", rl);

  // Same guard update-sop-with-version.ts enforces for dashboard edits - a
  // SOP marked "review every change" can't be silently overwritten by a
  // direct API call any more than by a direct dashboard edit can.
  if (current.require_review) {
    return apiError(
      "This SOP requires review for every change and can't be updated directly via the API.",
      409, "REVIEW_REQUIRED", rl
    );
  }

  let body: PatchSopBody;
  try {
    body = (await req.json()) as PatchSopBody;
  } catch {
    return apiError("Request body must be valid JSON.", 400, "VALIDATION_ERROR", rl);
  }

  if (
    body.title === undefined && body.trigger === undefined && body.steps === undefined &&
    body.roles === undefined && body.description === undefined && body.definitions === undefined &&
    body.input_type === undefined
  ) {
    return apiError(
      "Request body is empty. Provide at least one field to update.",
      400, "VALIDATION_ERROR", rl
    );
  }

  if (body.title !== undefined && (typeof body.title !== "string" || !body.title.trim())) {
    return apiError("`title` must be a non-empty string.", 400, "VALIDATION_ERROR", rl);
  }
  if (body.roles !== undefined && !Array.isArray(body.roles)) {
    return apiError("`roles` must be an array.", 400, "VALIDATION_ERROR", rl);
  }
  if (body.definitions !== undefined && !Array.isArray(body.definitions)) {
    return apiError("`definitions` must be an array.", 400, "VALIDATION_ERROR", rl);
  }

  let steps = current.steps;
  if (body.steps !== undefined) {
    const stepsResult = validateAndSanitizeSteps(body.steps);
    if (stepsResult.error || !stepsResult.steps) {
      return apiError(stepsResult.error ?? "Invalid `steps`.", 400, "VALIDATION_ERROR", rl);
    }
    steps = stepsResult.steps;
  }

  let inputType = current.input_type;
  if (body.input_type !== undefined) {
    if (!(INPUT_TYPES as readonly string[]).includes(body.input_type)) {
      return apiError(
        `\`input_type\` must be one of: ${INPUT_TYPES.join(", ")}.`,
        400, "VALIDATION_ERROR", rl
      );
    }
    inputType = body.input_type as SopRow["input_type"];
  }

  // applySopUpdate always overwrites the full SOP (it snapshots the current
  // content into sop_versions first) - merge the partial PATCH body onto
  // the current row so omitted fields stay unchanged, same contract as
  // before.
  const mergedDraft: SopDraft = {
    title:       body.title !== undefined ? body.title.trim() : current.title,
    trigger:     body.trigger !== undefined ? body.trigger : current.trigger,
    steps,
    roles:       body.roles ?? current.roles,
    notes:       body.description !== undefined ? body.description : current.notes,
    definitions: body.definitions ?? current.definitions,
    inputType:   inputType as SopDraft["inputType"],
    rawContent:  "",
    unattachedMedia: current.unattached_media,
  };

  // No session user for an API-key request - applySopUpdate accepts null
  // and records the version snapshot as system/API-authored.
  const updateResult = await applySopUpdate(admin, workspaceId, id, mergedDraft, null);
  if (updateResult.error) return apiError(updateResult.error, 500, "INTERNAL_ERROR", rl);

  const { data, error } = await admin
    .from("sops")
    .select(SOP_API_SELECT)
    .eq("id", id)
    .single();

  if (error || !data) return apiError("SOP updated, but failed to load it back.", 500, "INTERNAL_ERROR", rl);

  const tagsBySopId = await getTagsForSopIds(admin, [id]);

  return apiOk({ data: toApiSop(data as SopApiRow, tagsBySopId.get(id) ?? []) }, 200, rl);
}

// ── DELETE /api/v1/sops/:id ───────────────────────────────────────────────

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const auth = await validateApiKey(req);
  if (auth.error || !auth.ctx) {
    return apiError(auth.error ?? "Unauthorized", auth.status ?? 401, auth.code ?? "INVALID_API_KEY");
  }
  const { workspaceId } = auth.ctx;
  const rl = rateLimitHeaders(auth.ctx);
  const { id } = await params;

  const admin = getAdminClient();

  // Verify it exists in this workspace before deleting
  const { data: existing } = await admin
    .from("sops")
    .select("id")
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .single();

  if (!existing) return apiError("SOP not found.", 404, "NOT_FOUND", rl);

  const { error } = await admin
    .from("sops")
    .delete()
    .eq("id", id)
    .eq("workspace_id", workspaceId);

  if (error) return apiError("Failed to delete SOP.", 500, "INTERNAL_ERROR", rl);

  void dispatchWebhookEvent(workspaceId, "sop.deleted", { id });

  return apiOk({ deleted: true, id }, 200, rl);
}
