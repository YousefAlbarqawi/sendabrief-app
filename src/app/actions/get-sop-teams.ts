"use server";

import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getPlanLimits } from "@/lib/plan-gates";

export interface SopTeamRow {
  teamSopId: string;
  teamId: string;
  teamName: string;
}

export interface GetSopTeamsResult {
  teams?: SopTeamRow[];
  error?: string;
}

function adminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

/** Returns the teams a SOP currently belongs to, so the SOP-side "manage teams" picker can render checked state. */
export async function getSopTeams(sopId: string): Promise<GetSopTeamsResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const admin = adminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").teams) {
    return { error: "Teams are available on the Sendabrief Pro plan." };
  }

  const { data: sop } = await admin.from("sops").select("id").eq("id", sopId).eq("workspace_id", workspaceId).maybeSingle();
  if (!sop) return { error: "Procedure not found." };

  const { data: rows, error } = await admin
    .from("team_sops")
    .select("id, team_id, teams(id, name)")
    .eq("sop_id", sopId);

  if (error) return { error: "Failed to load teams for this procedure." };

  const teams: SopTeamRow[] = (rows ?? [])
    .filter((row): row is typeof row & { teams: { id: string; name: string } } => !!row.teams)
    .map((row) => ({
      teamSopId: row.id,
      teamId: row.teams.id,
      teamName: row.teams.name,
    }));

  return { teams };
}
