"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";
import type { SopGrantRole } from "@/types/supabase";

export interface GrantSopAccessResult {
  success?: true;
  error?: string;
}

/**
 * Grants one workspace member access to one SOP, independent of team
 * membership. Owner/Manager only — mirrors the gating on team member-role
 * changes (`update-team-member-role.ts`).
 */
export async function grantSopAccess(
  sopId: string,
  userId: string,
  role: SopGrantRole
): Promise<GrantSopAccessResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Workspace not found." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or a manager can grant SOP access." };
  }

  // Granting to yourself is always a no-op row: this action is owner/manager
  // only, and those roles already see every SOP. Rejected here as well as
  // hidden in the UI, since the UI is not the boundary.
  if (userId === user.id) {
    return { error: "You already have access to every SOP in this workspace." };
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

  const [{ data: sop }, { data: member }] = await Promise.all([
    admin.from("sops").select("id, workspace_id").eq("id", sopId).maybeSingle(),
    admin
      .from("workspace_members")
      .select("user_id")
      .eq("workspace_id", workspaceId)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (!sop || sop.workspace_id !== workspaceId) {
    return { error: "SOP not found." };
  }
  if (!member) {
    return { error: "That person isn't a member of this workspace." };
  }

  const { error } = await admin
    .from("sop_grants")
    .upsert(
      { sop_id: sopId, user_id: userId, role, granted_by: user.id },
      { onConflict: "sop_id,user_id" }
    );

  if (error) {
    console.error("[grant-sop-access]", error);
    return { error: "Failed to grant access." };
  }

  return { success: true };
}
