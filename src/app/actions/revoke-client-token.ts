"use server";

import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getMemberContext } from "@/lib/get-member-context";

export interface RevokeClientTokenResult {
  success?: true;
  error?: string;
}

export async function revokeClientToken(
  tokenId: string
): Promise<RevokeClientTokenResult> {
  const workspaceResult = await getWorkspace();
  if (workspaceResult.error || !workspaceResult.workspace) {
    return { error: workspaceResult.error ?? "Workspace not found." };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const ctx = await getMemberContext(workspaceResult.workspace.id, user.id);
  if (!ctx?.canShareWithClients) {
    return { error: "You don't have permission to revoke client links." };
  }

  // Verify the token belongs to this workspace before revoking
  const { error } = await supabase
    .from("client_access_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", tokenId)
    .eq("workspace_id", workspaceResult.workspace.id);

  if (error) {
    console.error("[revoke-client-token]", error);
    return { error: error.message };
  }

  return { success: true };
}
