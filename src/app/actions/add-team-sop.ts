"use server";

import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";

export interface AddTeamSopResult {
  success?: boolean;
  error?: string;
}

function adminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function addTeamSop(teamId: string, sopId: string): Promise<AddTeamSopResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) return { error: "Only the workspace owner or an admin can manage team procedures." };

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

  const { data: sop } = await admin.from("sops").select("id").eq("id", sopId).eq("workspace_id", workspaceId).single();
  if (!sop) return { error: "Procedure not found." };

  const { error } = await admin.from("team_sops").insert({ team_id: teamId, sop_id: sopId });

  if (error) {
    if (error.code === "23505") return { error: "Already added to this team." };
    return { error: "Failed to add procedure." };
  }
  return { success: true };
}
