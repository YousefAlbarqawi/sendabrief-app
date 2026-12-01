"use server";

import { createHash, randomBytes } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getAuthedUser } from "@/lib/require-auth";

export interface GenerateExtensionTokenResult {
  error?: string;
  /** Full raw token — shown ONCE, never stored. Paste into the extension popup. */
  rawToken?: string;
  createdAt?: string;
}

/**
 * Mints a bearer token the Chrome extension uses to authenticate against
 * /api/extension/*. Free for every signed-in user — screen recording has no
 * plan gate, unlike the existing Pro-only api_keys flow. See
 * src/lib/extension-auth.ts for the rationale.
 */
export async function generateExtensionToken(): Promise<GenerateExtensionTokenResult> {
  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const supabase = await createClient();
  const { data: workspaceId, error: rpcError } = await supabase.rpc("my_workspace_id");
  if (rpcError || !workspaceId) return { error: "Could not determine workspace." };

  const rawToken = `sbext_${randomBytes(24).toString("hex")}`;
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");

  const admin = getAdminClient();

  // Revoke any existing tokens for this user — one active token at a time
  // keeps the popup's "connected" state unambiguous.
  await admin
    .from("extension_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .is("revoked_at", null);

  const { error: insertError } = await admin.from("extension_tokens").insert({
    user_id: user.id,
    workspace_id: workspaceId as string,
    token_hash: tokenHash,
  });

  if (insertError) return { error: "Failed to generate token." };

  return { rawToken, createdAt: new Date().toISOString() };
}
