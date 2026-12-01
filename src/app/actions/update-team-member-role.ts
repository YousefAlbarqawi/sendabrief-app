"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getAdminClient } from "@/lib/supabase/admin";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";
import type { TeamMemberRole } from "@/types/supabase";

export interface UpdateTeamMemberRoleResult {
  success?: boolean;
  error?: string;
}

/**
 * Only a Team Manager (for this team) or an account-wide Owner/Super
 * Manager can change another member's per-team role - mirrors
 * SweetProcess's "a manager can add and remove staff from the team."
 */
export async function updateTeamMemberRole(
  teamId: string,
  teamMemberId: string,
  role: TeamMemberRole
): Promise<UpdateTeamMemberRoleResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx) return { error: "Could not determine workspace." };

  const canManageThisTeam = ctx.isOwnerOrAdmin || ctx.teamRoles[teamId] === "manager";
  if (!canManageThisTeam) {
    return { error: "Only a Team Manager or Manager can change a member's role." };
  }

  const admin = getAdminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").teams) {
    return { error: "Teams are available on the Sendabrief Pro plan." };
  }

  const { data: team } = await admin.from("teams").select("workspace_id").eq("id", teamId).single();
  if (!team || team.workspace_id !== workspaceId) return { error: "Team not found." };

  const { data: targetMember } = await admin
    .from("team_members")
    .select("user_id")
    .eq("id", teamMemberId)
    .eq("team_id", teamId)
    .single();
  if (!targetMember) return { error: "Member not found." };
  if (targetMember.user_id === user.id) {
    return { error: "You can't change your own role." };
  }

  const { error } = await admin
    .from("team_members")
    .update({ role })
    .eq("id", teamMemberId)
    .eq("team_id", teamId);

  if (error) return { error: "Failed to update member's role." };

  return { success: true };
}
