"use server";

import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";

export interface RemoveTeamMemberResult {
  success?: boolean;
  error?: string;
}

function adminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function removeTeamMember(teamId: string, teamMemberId: string): Promise<RemoveTeamMemberResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  const canManageThisTeam = ctx?.isOwnerOrAdmin || ctx?.teamRoles[teamId] === "manager";
  if (!canManageThisTeam) return { error: "Only a Team Manager or Manager can manage team members." };

  const admin = adminClient();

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
    return { error: "You can't remove yourself from the team." };
  }

  const { error } = await admin
    .from("team_members")
    .delete()
    .eq("id", teamMemberId)
    .eq("team_id", teamId);

  if (error) return { error: "Failed to remove member." };
  return { success: true };
}
