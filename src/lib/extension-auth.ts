/**
 * Auth for the Chrome extension's HTTP API (src/app/api/extension/*).
 *
 * The extension runs in a different origin than the Next.js app, so it can't
 * rely on the session cookie (that's what makes Server Actions same-origin
 * only) and it isn't eligible for the existing `api_keys` infra, which is
 * gated to Sendabrief Pro (see src/lib/api-auth.ts) — screen recording is
 * explicitly free for everyone, no paid-tier gating, per the overview doc.
 *
 * Chosen approach: a short, dedicated `extension_tokens` table. The user
 * generates a token from the web app (authenticated normally, via
 * generate-extension-token.ts) and pastes it into the extension's popup
 * during setup. The extension then sends it as `Authorization: Bearer <token>`
 * on every request to /api/extension/*. This mirrors the api_keys bearer-token
 * pattern without the plan gate.
 *
 * A token can also be anonymous: minted on the public /try page by a visitor
 * with no account (see generate-anon-extension-token.ts). Those have a null
 * user/workspace and a short expiry, and their captured sessions live in
 * `recording_sessions` keyed by token id until the visitor signs up. Callers
 * MUST branch on `isAnonymous` before doing anything workspace-scoped.
 */

import { createHash } from "crypto";
import { getAdminClient } from "@/lib/supabase/admin";
import type { NextRequest } from "next/server";

export interface ExtensionAuthContext {
  /** Null for a token minted on /try by a visitor with no account. */
  userId: string | null;
  /** Null for an anonymous token — there is no workspace to write into yet. */
  workspaceId: string | null;
  tokenId: string;
  /** True when this token belongs to an anonymous /try visitor. */
  isAnonymous: boolean;
}

export async function validateExtensionToken(
  req: NextRequest
): Promise<{ ctx: ExtensionAuthContext } | { error: string; status: number }> {
  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return {
      error: "Missing Authorization header. Expected: Authorization: Bearer <extension-token>",
      status: 401,
    };
  }

  const rawToken = authHeader.slice(7).trim();
  if (!rawToken.startsWith("sbext_")) {
    return { error: "Invalid extension token format.", status: 401 };
  }

  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const admin = getAdminClient();

  const { data: row, error } = await admin
    .from("extension_tokens")
    .select("id, user_id, workspace_id, revoked_at, expires_at")
    .eq("token_hash", tokenHash)
    .single();

  if (error || !row) {
    return { error: "Invalid extension token.", status: 401 };
  }
  if (row.revoked_at) {
    return { error: "This extension token has been revoked.", status: 401 };
  }
  // Anonymous tokens carry an expiry; signed-in ones don't and stay valid
  // until explicitly revoked.
  if (row.expires_at && new Date(row.expires_at) < new Date()) {
    return { error: "This extension session has expired. Reload the page to reconnect.", status: 401 };
  }

  void admin
    .from("extension_tokens")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", row.id);

  return {
    ctx: {
      userId: row.user_id,
      workspaceId: row.workspace_id,
      tokenId: row.id,
      isAnonymous: row.user_id === null,
    },
  };
}

export const EXTENSION_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Max-Age": "86400",
};

export function extApiError(message: string, status: number): Response {
  return Response.json({ error: message }, { status, headers: EXTENSION_CORS_HEADERS });
}

export function extApiOk<T>(data: T, status = 200): Response {
  return Response.json(data, { status, headers: EXTENSION_CORS_HEADERS });
}
