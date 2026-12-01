"use server";

import { createClient } from "@/lib/supabase/server";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";
import type { PlanTier } from "@/types/supabase";

export interface CreateClientTokenResult {
  token?: { id: string; label: string; token: string; created_at: string };
  error?: string;
  upgradeRequired?: true;
  requiredPlan?: PlanTier;
}

export async function createClientToken(
  label: string,
  sopIds?: string[]
): Promise<CreateClientTokenResult> {
  const workspaceResult = await getWorkspace();
  if (workspaceResult.error || !workspaceResult.workspace) {
    return { error: workspaceResult.error ?? "Workspace not found." };
  }

  const plan = (workspaceResult.workspace.plan ?? "free") as PlanTier;
  const limits = getPlanLimits(plan);

  if (!limits.clientWorkspaceSharing) {
    return { error: "upgrade_required", upgradeRequired: true, requiredPlan: "pro" };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const ctx = await getMemberContext(workspaceResult.workspace.id, user.id);
  if (!ctx?.canShareWithClients) {
    return { error: "You don't have permission to create client links." };
  }

  const { data, error } = await supabase
    .from("client_access_tokens")
    .insert({
      workspace_id: workspaceResult.workspace.id,
      label: label.trim() || "Client link",
    })
    .select("id, label, token, created_at")
    .single();

  if (error || !data) {
    console.error("[create-client-token]", error);
    return { error: error?.message ?? "Failed to create client link." };
  }

  const scopedSopIds = (sopIds ?? []).filter(Boolean);
  if (scopedSopIds.length > 0) {
    // Only scope to SOPs that actually belong to this workspace.
    const { data: ownedSops } = await supabase
      .from("sops")
      .select("id")
      .eq("workspace_id", workspaceResult.workspace.id)
      .in("id", scopedSopIds);

    const validIds = (ownedSops ?? []).map((s) => s.id);
    if (validIds.length > 0) {
      const { error: scopeError } = await supabase
        .from("client_access_token_sops")
        .insert(validIds.map((sopId) => ({ client_access_token_id: data.id, sop_id: sopId })));

      if (scopeError) {
        console.error("[create-client-token] scope insert failed", scopeError);
      }
    }
  }

  return { token: data };
}
