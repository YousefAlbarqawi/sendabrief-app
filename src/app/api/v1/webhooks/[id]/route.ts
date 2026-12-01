/**
 * GET    /api/v1/webhooks/:id - fetch a single webhook (no secret)
 * PATCH  /api/v1/webhooks/:id - update name, url, events, or enabled
 * DELETE /api/v1/webhooks/:id - unsubscribe / delete
 *
 * Auth:  Authorization: Bearer <api-key>  (Sendabrief Pro only)
 * CORS:  open - any origin may call this endpoint
 *
 * DELETE here is the "unsubscribe" half of the Zapier REST Hook contract -
 * Zapier calls this with the id returned from the POST /api/v1/webhooks
 * response when a user turns their Zap off.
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
import { validateWebhookUrl } from "@/lib/validate-webhook-url";
import { WEBHOOK_EVENTS, type WebhookEvent } from "@/lib/webhook-events";

const WEBHOOK_SELECT = "id, name, url, events, enabled, created_at, last_triggered_at";

// ── CORS preflight ─────────────────────────────────────────────────────────

export function OPTIONS(): Response {
  return corsPreflightResponse();
}

// ── GET /api/v1/webhooks/:id ────────────────────────────────────────────────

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
    .from("webhooks")
    .select(WEBHOOK_SELECT)
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .single();

  if (error || !data) return apiError("Webhook not found.", 404, "NOT_FOUND", rl);

  return apiOk({ data }, 200, rl);
}

// ── PATCH /api/v1/webhooks/:id ──────────────────────────────────────────────

interface PatchWebhookBody {
  name?: string;
  url?: string;
  events?: string[];
  enabled?: boolean;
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

  let body: PatchWebhookBody;
  try {
    body = (await req.json()) as PatchWebhookBody;
  } catch {
    return apiError("Request body must be valid JSON.", 400, "VALIDATION_ERROR", rl);
  }

  const update: { name?: string; url?: string; events?: WebhookEvent[]; enabled?: boolean } = {};

  if (body.name !== undefined) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      return apiError("`name` must be a non-empty string.", 400, "VALIDATION_ERROR", rl);
    }
    update.name = body.name.trim();
  }

  if (body.url !== undefined) {
    const urlCheck = await validateWebhookUrl(body.url);
    if (!urlCheck.ok) return apiError(urlCheck.error, 400, "VALIDATION_ERROR", rl);
    update.url = body.url;
  }

  if (body.events !== undefined) {
    if (!Array.isArray(body.events)) {
      return apiError("`events` must be an array.", 400, "VALIDATION_ERROR", rl);
    }
    const validEvents = body.events.filter((e): e is WebhookEvent =>
      (WEBHOOK_EVENTS as readonly string[]).includes(e)
    );
    if (validEvents.length === 0) {
      return apiError(
        `\`events\` must include at least one of: ${WEBHOOK_EVENTS.join(", ")}.`,
        400, "VALIDATION_ERROR", rl
      );
    }
    update.events = validEvents;
  }

  if (body.enabled !== undefined) {
    if (typeof body.enabled !== "boolean") {
      return apiError("`enabled` must be a boolean.", 400, "VALIDATION_ERROR", rl);
    }
    update.enabled = body.enabled;
  }

  if (Object.keys(update).length === 0) {
    return apiError("Request body is empty. Provide at least one field to update.", 400, "VALIDATION_ERROR", rl);
  }

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("webhooks")
    .update(update)
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .select(WEBHOOK_SELECT)
    .single();

  if (error || !data) return apiError("Webhook not found or update failed.", 404, "NOT_FOUND", rl);

  return apiOk({ data }, 200, rl);
}

// ── DELETE /api/v1/webhooks/:id ─────────────────────────────────────────────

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

  const { data: existing } = await admin
    .from("webhooks")
    .select("id")
    .eq("id", id)
    .eq("workspace_id", workspaceId)
    .single();

  if (!existing) return apiError("Webhook not found.", 404, "NOT_FOUND", rl);

  const { error } = await admin
    .from("webhooks")
    .delete()
    .eq("id", id)
    .eq("workspace_id", workspaceId);

  if (error) return apiError("Failed to delete webhook.", 500, "INTERNAL_ERROR", rl);

  return apiOk({ deleted: true, id }, 200, rl);
}
