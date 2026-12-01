/**
 * DELETE /api/extension/sessions/[id]
 *
 * Deletes one saved recording session, called from the extension side
 * panel's "Saved recordings" list. Auth: bearer extension token, see
 * src/lib/extension-auth.ts.
 */

import type { NextRequest } from "next/server";
import { getAdminClient } from "@/lib/supabase/admin";
import {
  validateExtensionToken,
  extApiError,
  extApiOk,
  EXTENSION_CORS_HEADERS,
} from "@/lib/extension-auth";

export const runtime = "nodejs";

export async function OPTIONS(): Promise<Response> {
  return new Response(null, { status: 204, headers: EXTENSION_CORS_HEADERS });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
): Promise<Response> {
  const auth = await validateExtensionToken(req);
  if ("error" in auth) return extApiError(auth.error, auth.status);
  const { userId, tokenId, isAnonymous } = auth.ctx;
  const { id } = await params;

  const admin = getAdminClient();
  // Same scoping split as the list route: anonymous rows belong to a token,
  // not a user.
  const del = admin.from("recording_sessions").delete({ count: "exact" }).eq("id", id);
  const { error, count } = await (isAnonymous
    ? del.eq("anon_token_id", tokenId)
    : del.eq("user_id", userId!));

  if (error) return extApiError("Failed to delete the recording session.", 500);
  if (!count) return extApiError("Recording session not found.", 404);

  return extApiOk({ ok: true });
}
