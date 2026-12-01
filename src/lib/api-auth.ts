/**
 * API authentication, rate-limiting, and response helpers for /api/v1/* routes.
 *
 * Auth:       validates `Authorization: Bearer <key>` via SHA-256 hash lookup.
 * Rate limit: 100 req / 60 s per key - in-memory sliding window with periodic
 *             stale-entry cleanup.  Swap the Map for Upstash when multi-region
 *             or cross-instance consistency is required.
 * CORS:       all responses include permissive CORS headers so browser-based
 *             clients (custom dashboards, Zapier, etc.) work without a proxy.
 */

import { createHash } from "crypto";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";
import type { PlanTier } from "@/types/supabase";
import type { NextRequest } from "next/server";

// ── CORS ───────────────────────────────────────────────────────────────────

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin":  "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age":       "86400",
};

/** Respond to CORS preflight (OPTIONS) requests. */
export function corsPreflightResponse(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

// ── Error codes ────────────────────────────────────────────────────────────

/** Machine-readable error codes returned alongside the human error string. */
export type ApiErrorCode =
  | "MISSING_AUTH"
  | "INVALID_KEY_FORMAT"
  | "INVALID_API_KEY"
  | "KEY_REVOKED"
  | "PLAN_REQUIRED"
  | "RATE_LIMITED"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "REVIEW_REQUIRED"
  | "INTERNAL_ERROR";

// ── Response helpers ───────────────────────────────────────────────────────

/**
 * Returns a JSON error response with CORS headers and a machine-readable code.
 * @param extraHeaders  Additional headers to merge (e.g. X-RateLimit-*).
 */
export function apiError(
  message: string,
  status: number,
  code: ApiErrorCode = "INTERNAL_ERROR",
  extraHeaders?: Record<string, string>
): Response {
  return Response.json(
    { error: message, code },
    { status, headers: { ...CORS_HEADERS, ...extraHeaders } }
  );
}

/**
 * Returns a successful JSON response with CORS headers.
 * @param extraHeaders  Additional headers to merge (e.g. X-RateLimit-*).
 */
export function apiOk<T>(
  data: T,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  return Response.json(data, {
    status,
    headers: { ...CORS_HEADERS, ...extraHeaders },
  });
}

// ── In-memory rate limiter ─────────────────────────────────────────────────

export const RATE_LIMIT = 100; // requests per window
export const WINDOW_MS  = 60_000; // 1 minute

interface RateEntry {
  count: number;
  windowStart: number;
}

const rateLimitMap = new Map<string, RateEntry>();

// Purge stale entries every 500 calls to prevent unbounded memory growth.
// Each entry is at most WINDOW_MS * 2 old before it's eligible for removal.
let _cleanupCounter = 0;
const CLEANUP_EVERY = 500;

function checkRateLimit(keyId: string): {
  allowed: boolean;
  remaining: number;
  resetAt: number; // Unix ms timestamp
} {
  const now = Date.now();

  // Periodic cleanup - O(n) scan but only runs every CLEANUP_EVERY calls
  _cleanupCounter++;
  if (_cleanupCounter >= CLEANUP_EVERY) {
    _cleanupCounter = 0;
    rateLimitMap.forEach((v, k) => {
      if (now - v.windowStart > WINDOW_MS * 2) rateLimitMap.delete(k);
    });
  }

  const entry = rateLimitMap.get(keyId);

  // Expired or new window - reset
  if (!entry || now - entry.windowStart > WINDOW_MS) {
    rateLimitMap.set(keyId, { count: 1, windowStart: now });
    return { allowed: true, remaining: RATE_LIMIT - 1, resetAt: now + WINDOW_MS };
  }

  // Within window, over limit
  if (entry.count >= RATE_LIMIT) {
    return {
      allowed: false,
      remaining: 0,
      resetAt: entry.windowStart + WINDOW_MS,
    };
  }

  // Within window, increment
  entry.count++;
  return {
    allowed: true,
    remaining: RATE_LIMIT - entry.count,
    resetAt: entry.windowStart + WINDOW_MS,
  };
}

// ── Types ──────────────────────────────────────────────────────────────────

export interface AuthContext {
  workspaceId: string;
  keyId: string;
  /** Rate-limit info for X-RateLimit-* response headers. */
  rateLimit: { remaining: number; resetAt: number };
}

/** Build `X-RateLimit-*` headers from an AuthContext. */
export function rateLimitHeaders(ctx: AuthContext): Record<string, string> {
  return {
    "X-RateLimit-Limit":     String(RATE_LIMIT),
    "X-RateLimit-Remaining": String(ctx.rateLimit.remaining),
    "X-RateLimit-Reset":     String(Math.ceil(ctx.rateLimit.resetAt / 1000)),
  };
}

// ── Main validator ─────────────────────────────────────────────────────────

/**
 * Validates the Bearer token in the request.
 * Returns `{ ctx }` on success or `{ error, status, code }` on failure.
 */
export async function validateApiKey(req: NextRequest): Promise<
  | { ctx: AuthContext; error?: never; status?: never; code?: never }
  | { error: string; status: number; code: ApiErrorCode; ctx?: never }
> {
  const authHeader = req.headers.get("authorization") ?? "";

  if (!authHeader.startsWith("Bearer ")) {
    return {
      error: "Missing Authorization header. Expected: Authorization: Bearer <api-key>",
      status: 401,
      code: "MISSING_AUTH",
    };
  }

  const rawKey = authHeader.slice(7).trim();
  if (!rawKey.startsWith("sb_")) {
    return { error: "Invalid API key format.", status: 401, code: "INVALID_KEY_FORMAT" };
  }

  const keyHash = createHash("sha256").update(rawKey).digest("hex");
  const admin   = getAdminClient();

  // Single query: fetch key + joined workspace plan in one round-trip
  const { data: keyRow, error: dbErr } = await admin
    .from("api_keys")
    .select("id, workspace_id, revoked_at, workspaces(plan)")
    .eq("key_hash", keyHash)
    .single();

  if (dbErr || !keyRow) {
    return { error: "Invalid API key.", status: 401, code: "INVALID_API_KEY" };
  }

  if (keyRow.revoked_at) {
    return { error: "This API key has been revoked.", status: 401, code: "KEY_REVOKED" };
  }

  // Plan gate - Pro only (checked at request time so downgrades take effect immediately)
  const wsJoin  = keyRow.workspaces as unknown;
  const plan    = wsJoin && typeof wsJoin === "object" && !Array.isArray(wsJoin)
    ? (wsJoin as { plan: string }).plan
    : null;

  if (!getPlanLimits((plan ?? "free") as PlanTier).apiAccess) {
    return {
      error: "API access is available on the Sendabrief Pro plan.",
      status: 403,
      code: "PLAN_REQUIRED",
    };
  }

  // Rate limit
  const rl = checkRateLimit(keyRow.id as string);
  if (!rl.allowed) {
    return {
      error: `Rate limit exceeded. Maximum ${RATE_LIMIT} requests per minute.`,
      status: 429,
      code: "RATE_LIMITED",
    };
  }

  // Touch last_used_at asynchronously - don't block the response, but do catch errors
  void admin
    .from("api_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", keyRow.id);

  return {
    ctx: {
      workspaceId: keyRow.workspace_id as string,
      keyId:       keyRow.id as string,
      rateLimit:   { remaining: rl.remaining, resetAt: rl.resetAt },
    },
  };
}
