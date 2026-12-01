"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";

export interface TeamLinkGap {
  id: string;
  title: string;
}

export interface GetTeamLinkGapsResult {
  gaps?: TeamLinkGap[];
  error?: string;
}

/**
 * SOPs that the given SOPs link to but that this team does not have.
 *
 * Assigning a procedure to a team without the procedures it points at hands
 * that team a document with dead references in it: a team-scoped member sees
 * those links as inert text. This is what the assignment UI warns with.
 *
 * Accepts several source SOPs so the team page can answer the same question
 * for a batch without one round trip per SOP.
 */
export async function getTeamLinkGaps(
  teamId: string,
  sopIds: string[]
): Promise<GetTeamLinkGapsResult> {
  if (sopIds.length === 0) return { gaps: [] };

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
  const { data: team } = await admin
    .from("teams")
    .select("id, workspace_id")
    .eq("id", teamId)
    .maybeSingle();
  if (!team || team.workspace_id !== workspaceId) return { error: "Team not found." };

  const [{ data: linkRows }, { data: teamSopRows }] = await Promise.all([
    admin
      .from("sop_links")
      .select("target_sop_id")
      .eq("workspace_id", workspaceId)
      .in("source_sop_id", sopIds),
    admin.from("team_sops").select("sop_id").eq("team_id", teamId),
  ]);

  const teamSopIds = new Set((teamSopRows ?? []).map((row) => row.sop_id));
  const missingIds = Array.from(
    new Set(
      (linkRows ?? [])
        .map((row) => row.target_sop_id)
        .filter((id) => !teamSopIds.has(id) && !sopIds.includes(id))
    )
  );
  if (missingIds.length === 0) return { gaps: [] };

  const { data: sops } = await admin
    .from("sops")
    .select("id, title")
    .eq("workspace_id", workspaceId)
    .in("id", missingIds)
    .order("title");

  return { gaps: (sops ?? []).map((row) => ({ id: row.id, title: row.title })) };
}
