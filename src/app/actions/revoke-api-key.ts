"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getMemberContext } from "@/lib/get-member-context";

export interface RevokeApiKeyResult {
  error?: string;
  success?: boolean;
}

export async function revokeApiKey(keyId: string): Promise<RevokeApiKeyResult> {
  if (!keyId) return { error: "Key ID is required." };

  const wsResult = await getWorkspace();
  if (wsResult.error || !wsResult.workspace) {
    return { error: wsResult.error ?? "Could not load workspace." };
  }
  const workspace = wsResult.workspace;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };
  const ctx = await getMemberContext(workspace.id, user.id);
  if (!ctx?.canUseApi) {
    return { error: "You don't have permission to revoke API keys." };
  }

  const admin = getAdminClient();
  const { error } = await admin
    .from("api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", keyId)
    .eq("workspace_id", workspace.id) // workspace-scope guard
    .is("revoked_at", null);          // idempotent - won't re-revoke

  if (error) return { error: "Failed to revoke key." };
  return { success: true };
}
