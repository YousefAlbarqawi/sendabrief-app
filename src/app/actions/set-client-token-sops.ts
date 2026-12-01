"use server";

import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";
import type { PlanTier } from "@/types/supabase";

export interface SetClientTokenSopsResult {
  success?: true;
  error?: string;
}

/**
 * Replaces the SOP scope for a client access token. An empty `sopIds`
 * array means "unscoped" (the token grants access to every SOP in the
 * workspace) — this is the existing default behavior for tokens created
 * before per-SOP scoping existed.
 */
export async function setClientTokenSops(
  tokenId: string,
  sopIds: string[]
): Promise<SetClientTokenSopsResult> {
  const workspaceResult = await getWorkspace();
  if (workspaceResult.error || !workspaceResult.workspace) {
    return { error: workspaceResult.error ?? "Workspace not found." };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const ctx = await getMemberContext(workspaceResult.workspace.id, user.id);
  if (!ctx?.canShareWithClients) {
    return { error: "You don't have permission to manage client links." };
  }

  // Same gate as createClientToken: re-scoping a token is managing the client
  // portal, which is Pro-only. Revoking is deliberately left ungated so a
  // downgraded workspace can still shut its old links down.
  if (!getPlanLimits((workspaceResult.workspace.plan ?? "free") as PlanTier).clientWorkspaceSharing) {
    return { error: "Client portal sharing is available on the Sendabrief Pro plan." };
  }

  const { data: tokenRow, error: tokenError } = await supabase
    .from("client_access_tokens")
    .select("id")
    .eq("id", tokenId)
    .eq("workspace_id", workspaceResult.workspace.id)
    .single();

  if (tokenError || !tokenRow) {
    return { error: "Client link not found." };
  }

  const cleanIds = Array.from(new Set(sopIds.filter(Boolean)));

  let validIds: string[] = [];
  if (cleanIds.length > 0) {
    const { data: ownedSops } = await supabase
      .from("sops")
      .select("id")
      .eq("workspace_id", workspaceResult.workspace.id)
      .in("id", cleanIds);
    validIds = (ownedSops ?? []).map((s) => s.id);
  }

  const { error: deleteError } = await supabase
    .from("client_access_token_sops")
    .delete()
    .eq("client_access_token_id", tokenId);

  if (deleteError) {
    console.error("[set-client-token-sops] delete failed", deleteError);
    return { error: "Failed to update link scope." };
  }

  if (validIds.length > 0) {
    const { error: insertError } = await supabase
      .from("client_access_token_sops")
      .insert(validIds.map((sopId) => ({ client_access_token_id: tokenId, sop_id: sopId })));

    if (insertError) {
      console.error("[set-client-token-sops] insert failed", insertError);
      return { error: "Failed to update link scope." };
    }
  }

  return { success: true };
}
