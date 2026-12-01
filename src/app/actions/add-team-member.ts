"use server";

import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";

export interface AddTeamMemberResult {
  success?: boolean;
  error?: string;
}

function adminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

/** userId must already be a member of the active workspace (workspace_members). */
export async function addTeamMember(teamId: string, userId: string): Promise<AddTeamMemberResult> {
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

  const { data: membership } = await admin
    .from("workspace_members")
    .select("id")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .single();
  if (!membership) return { error: "That person isn't a member of this workspace." };

  const { error } = await admin
    .from("team_members")
    .insert({ team_id: teamId, user_id: userId });

  if (error) {
    if (error.code === "23505") return { error: "Already on this team." };
    return { error: "Failed to add member." };
  }
  return { success: true };
}
