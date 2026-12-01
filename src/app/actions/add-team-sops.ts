"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";

export interface AddTeamSopsResult {
  added?: number;
  error?: string;
}

/**
 * Adds several SOPs to a team at once. Sibling of addTeamSop, for the
 * "the SOP you just assigned links to these, add them too" flow: doing that
 * one action per SOP would leave the team half-assigned if one call failed.
 *
 * Rows that already exist are ignored rather than treated as an error - the
 * end state the caller asked for is what matters.
 */
export async function addTeamSops(teamId: string, sopIds: string[]): Promise<AddTeamSopsResult> {
  if (sopIds.length === 0) return { added: 0 };

  const supabase = await createClient();

  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or a manager can manage team procedures." };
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

  const [{ data: team }, { data: sops }] = await Promise.all([
    admin.from("teams").select("id, workspace_id").eq("id", teamId).maybeSingle(),
    admin.from("sops").select("id").eq("workspace_id", workspaceId).in("id", sopIds),
  ]);

  if (!team || team.workspace_id !== workspaceId) return { error: "Team not found." };

  const validIds = (sops ?? []).map((row) => row.id);
  if (validIds.length === 0) return { added: 0 };

  const { error } = await admin
    .from("team_sops")
    .upsert(
      validIds.map((sopId) => ({ team_id: teamId, sop_id: sopId })),
      { onConflict: "team_id,sop_id", ignoreDuplicates: true }
    );

  if (error) {
    console.error("[add-team-sops]", error);
    return { error: "Failed to add the linked procedures." };
  }

  return { added: validIds.length };
}
