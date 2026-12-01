"use server";

import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";

export interface UpdateTeamResult {
  success?: boolean;
  error?: string;
}

function adminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function updateTeam(
  teamId: string,
  patch: { name?: string; description?: string | null }
): Promise<UpdateTeamResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  const canManageThisTeam = ctx?.isOwnerOrAdmin || ctx?.teamRoles[teamId] === "manager";
  if (!canManageThisTeam) return { error: "Only a Team Manager or Manager can edit this team." };

  const admin = adminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").teams) {
    return { error: "Teams are available on the Sendabrief Pro plan." };
  }

  const { data: existing } = await admin.from("teams").select("workspace_id").eq("id", teamId).single();
  if (!existing || existing.workspace_id !== workspaceId) return { error: "Team not found." };

  const update: { name?: string; description?: string | null } = {};
  if (patch.name !== undefined) {
    const trimmed = patch.name.trim();
    if (!trimmed) return { error: "Team name is required." };
    update.name = trimmed;
  }
  if (patch.description !== undefined) {
    update.description = patch.description?.trim() || null;
  }

  const { error } = await admin.from("teams").update(update).eq("id", teamId);
  if (error) return { error: "Failed to update team." };
  return { success: true };
}
