/**
 * GET  /api/v1/sops   - list SOPs in workspace (paginated)
 * POST /api/v1/sops   - create a SOP from structured JSON (no AI generation)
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
import { applySopCreate } from "@/lib/apply-sop-update";
import { SOP_API_SELECT, getTagsForSopIds, validateAndSanitizeSteps, toApiSop, type SopApiRow } from "@/lib/api-sop";
import { INPUT_TYPES, type SopDefinition } from "@/types/supabase";
import type { SopDraft } from "@/features/sop-generator/types";

// ── CORS preflight ─────────────────────────────────────────────────────────

export function OPTIONS(): Response {
  return corsPreflightResponse();
}

// ── GET /api/v1/sops ──────────────────────────────────────────────────────

export async function GET(req: NextRequest): Promise<Response> {
  const auth = await validateApiKey(req);
  if (auth.error || !auth.ctx) {
    return apiError(auth.error ?? "Unauthorized", auth.status ?? 401, auth.code ?? "INVALID_API_KEY");
  }
  const { workspaceId, rateLimit } = auth.ctx;
  const rl = rateLimitHeaders(auth.ctx);

  const { searchParams } = req.nextUrl;
  const page  = Math.max(1, parseInt(searchParams.get("page")  ?? "1",  10));
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") ?? "20", 10)));
  const from  = (page - 1) * limit;
  const to    = from + limit - 1;

  const admin = getAdminClient();
  const { data, error, count } = await admin
    .from("sops")
    .select(SOP_API_SELECT, { count: "exact" })
    .eq("workspace_id", workspaceId)
    .order("updated_at", { ascending: false })
    .range(from, to);

  if (error) return apiError("Failed to fetch SOPs.", 500, "INTERNAL_ERROR", rl);

  // Suppress unused variable warning - rateLimit info is already in `rl`
  void rateLimit;

  const sops = data ?? [];
  const tagsBySopId = await getTagsForSopIds(admin, sops.map((sop) => sop.id));

  return apiOk(
    {
      data: sops.map((sop) => toApiSop(sop as SopApiRow, tagsBySopId.get(sop.id) ?? [])),
      meta: {
        page,
        limit,
        total:      count ?? 0,
        totalPages: Math.ceil((count ?? 0) / limit),
      },
    },
    200,
    rl
  );
}

// ── POST /api/v1/sops ─────────────────────────────────────────────────────

interface CreateSopBody {
  title:       string;
  trigger?:    string | null;
  steps:       unknown;
  roles?:      string[];
  /** Called `notes` internally (see toApiSop in @/lib/api-sop) - the API's
   *  public field name matches what the product calls it everywhere else. */
  description?: string | null;
  definitions?: SopDefinition[];
  input_type?: string;
}

export async function POST(req: NextRequest): Promise<Response> {
  const auth = await validateApiKey(req);
  if (auth.error || !auth.ctx) {
    return apiError(auth.error ?? "Unauthorized", auth.status ?? 401, auth.code ?? "INVALID_API_KEY");
  }
  const { workspaceId } = auth.ctx;
  const rl = rateLimitHeaders(auth.ctx);

  let body: CreateSopBody;
  try {
    body = (await req.json()) as CreateSopBody;
  } catch {
    return apiError("Request body must be valid JSON.", 400, "VALIDATION_ERROR", rl);
  }

  // ── Validation ────────────────────────────────────────────────────────
  if (!body.title || typeof body.title !== "string" || !body.title.trim()) {
    return apiError("`title` is required and must be a non-empty string.", 400, "VALIDATION_ERROR", rl);
  }

  const stepsResult = validateAndSanitizeSteps(body.steps);
  if (stepsResult.error || !stepsResult.steps) {
    return apiError(stepsResult.error ?? "Invalid `steps`.", 400, "VALIDATION_ERROR", rl);
  }

  const inputType = body.input_type ?? "transcript";
  if (!(INPUT_TYPES as readonly string[]).includes(inputType)) {
    return apiError(
      `\`input_type\` must be one of: ${INPUT_TYPES.join(", ")}.`,
      400, "VALIDATION_ERROR", rl
    );
  }

  const draft: SopDraft = {
    title:       body.title.trim(),
    trigger:     body.trigger ?? null,
    steps:       stepsResult.steps,
    roles:       body.roles ?? [],
    notes:       body.description ?? null,
    definitions: body.definitions ?? [],
    inputType:   inputType as SopDraft["inputType"],
    rawContent:  "",
  };

  const admin = getAdminClient();

  // Routed through the same create path the dashboard uses (save-sop.ts,
  // approve-sop-draft.ts) so an API-created SOP counts toward the
  // workspace's SOP counter and dispatches `sop.created` consistently -
  // a raw insert here would silently skip both.
  const createResult = await applySopCreate(admin, workspaceId, draft);
  if (createResult.error || !createResult.id) {
    return apiError(createResult.error ?? "Failed to create SOP.", 500, "INTERNAL_ERROR", rl);
  }

  const { data, error } = await admin
    .from("sops")
    .select(SOP_API_SELECT)
    .eq("id", createResult.id)
    .single();

  if (error || !data) return apiError("SOP created, but failed to load it back.", 500, "INTERNAL_ERROR", rl);

  return apiOk({ data: toApiSop(data as SopApiRow, []) }, 201, rl);
}
