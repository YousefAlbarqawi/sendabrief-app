/**
 * GET  /api/v1/webhooks   - list webhooks in workspace
 * POST /api/v1/webhooks   - register a new webhook endpoint
 *
 * Auth:  Authorization: Bearer <api-key>  (Sendabrief Pro only)
 * CORS:  open - any origin may call this endpoint
 *
 * This is what lets a Zapier "REST Hook" trigger (or any other automation
 * platform) subscribe itself programmatically instead of requiring a human
 * to click through the dashboard - Zapier calls POST here with its own
 * targetUrl when a user turns a Zap on, and DELETE /api/v1/webhooks/:id
 * when they turn it off.
 */

import { randomBytes } from "crypto";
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
import { MAX_WEBHOOKS } from "@/lib/api-constants";

const WEBHOOK_SELECT = "id, name, url, events, enabled, created_at, last_triggered_at";

// ── CORS preflight ─────────────────────────────────────────────────────────

export function OPTIONS(): Response {
  return corsPreflightResponse();
}

// ── GET /api/v1/webhooks ───────────────────────────────────────────────────

export async function GET(req: NextRequest): Promise<Response> {
  const auth = await validateApiKey(req);
  if (auth.error || !auth.ctx) {
    return apiError(auth.error ?? "Unauthorized", auth.status ?? 401, auth.code ?? "INVALID_API_KEY");
  }
  const { workspaceId } = auth.ctx;
  const rl = rateLimitHeaders(auth.ctx);

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("webhooks")
    .select(WEBHOOK_SELECT)
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false });

  if (error) return apiError("Failed to fetch webhooks.", 500, "INTERNAL_ERROR", rl);

  return apiOk({ data }, 200, rl);
}

// ── POST /api/v1/webhooks ──────────────────────────────────────────────────

interface CreateWebhookBody {
  name?: string;
  url: string;
  events: string[];
  /** Zapier's REST Hook convention also sends `targetUrl` instead of `url`. */
  targetUrl?: string;
}

export async function POST(req: NextRequest): Promise<Response> {
  const auth = await validateApiKey(req);
  if (auth.error || !auth.ctx) {
    return apiError(auth.error ?? "Unauthorized", auth.status ?? 401, auth.code ?? "INVALID_API_KEY");
  }
  const { workspaceId } = auth.ctx;
  const rl = rateLimitHeaders(auth.ctx);

  let body: CreateWebhookBody;
  try {
    body = (await req.json()) as CreateWebhookBody;
  } catch {
    return apiError("Request body must be valid JSON.", 400, "VALIDATION_ERROR", rl);
  }

  const url = (body.url ?? body.targetUrl ?? "").trim();
  if (!url) {
    return apiError("`url` is required.", 400, "VALIDATION_ERROR", rl);
  }

  const events = Array.isArray(body.events) ? body.events : [];
  const validEvents = events.filter((e): e is WebhookEvent =>
    (WEBHOOK_EVENTS as readonly string[]).includes(e)
  );
  if (validEvents.length === 0) {
    return apiError(
      `\`events\` must include at least one of: ${WEBHOOK_EVENTS.join(", ")}.`,
      400, "VALIDATION_ERROR", rl
    );
  }

  const urlCheck = await validateWebhookUrl(url);
  if (!urlCheck.ok) {
    return apiError(urlCheck.error, 400, "VALIDATION_ERROR", rl);
  }

  const admin = getAdminClient();

  const { count, error: countErr } = await admin
    .from("webhooks")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId);

  if (countErr) return apiError("Failed to validate webhook count.", 500, "INTERNAL_ERROR", rl);
  if ((count ?? 0) >= MAX_WEBHOOKS) {
    return apiError(
      `You've reached the limit of ${MAX_WEBHOOKS} webhooks. Delete one before creating another.`,
      400, "VALIDATION_ERROR", rl
    );
  }

  const secret = "whsec_" + randomBytes(24).toString("hex");
  const name = (body.name ?? "").trim() || "API-registered webhook";

  const { data, error } = await admin
    .from("webhooks")
    .insert({
      workspace_id: workspaceId,
      name,
      url,
      secret,
      events: validEvents,
    })
    .select(`${WEBHOOK_SELECT}, secret`)
    .single();

  if (error || !data) return apiError("Failed to create webhook.", 500, "INTERNAL_ERROR", rl);

  // The signing secret is only ever returned here, at creation time - callers
  // (e.g. a Zapier REST Hook subscribe step) must store it themselves to
  // verify the X-Sendabrief-Signature header on later deliveries.
  return apiOk({ data }, 201, rl);
}
