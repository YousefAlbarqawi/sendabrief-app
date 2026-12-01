"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";

export interface RevokeSopAccessResult {
  success?: true;
  error?: string;
}

export async function revokeSopAccess(
  sopId: string,
  userId: string
): Promise<RevokeSopAccessResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Workspace not found." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or a manager can revoke SOP access." };
  }

  const admin = getAdminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").sopGrants) {
    return { error: "Per-SOP access grants are available on the Sendabrief Pro plan." };
  }

  const { data: sop } = await admin
    .from("sops")
    .select("id, workspace_id")
    .eq("id", sopId)
    .maybeSingle();

  if (!sop || sop.workspace_id !== workspaceId) {
    return { error: "SOP not found." };
  }

  const { error } = await admin
    .from("sop_grants")
    .delete()
    .eq("sop_id", sopId)
    .eq("user_id", userId);

  if (error) {
    console.error("[revoke-sop-access]", error);
    return { error: "Failed to revoke access." };
  }

  return { success: true };
}
