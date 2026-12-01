"use server";

import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";

export interface TeamListRow {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  memberCount: number;
  procedureCount: number;
}

export interface GetTeamsResult {
  teams?: TeamListRow[];
  error?: string;
}

function adminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function getTeams(): Promise<GetTeamsResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx) return { error: "Could not determine workspace." };

  const admin = adminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").teams) {
    return { error: "Teams are available on the Sendabrief Pro plan." };
  }

  let teamsQuery = admin
    .from("teams")
    .select("id, name, description, created_at")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true });

  // Team-scoped members (invited to a specific team) only see their own
  // team(s); owner/admin and unscoped members see every team, unchanged.
  if (ctx.isTeamScoped) {
    if (ctx.teamIds.length === 0) return { teams: [] };
    teamsQuery = teamsQuery.in("id", ctx.teamIds);
  }

  const { data: rows, error: teamsError } = await teamsQuery;

  if (teamsError || !rows) return { error: "Failed to load teams." };

  const teams: TeamListRow[] = await Promise.all(
    rows.map(async (row) => {
      const [{ count: memberCount }, { count: procedureCount }] = await Promise.all([
        admin.from("team_members").select("id", { count: "exact", head: true }).eq("team_id", row.id),
        admin.from("team_sops").select("id", { count: "exact", head: true }).eq("team_id", row.id),
      ]);
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        created_at: row.created_at,
        memberCount: memberCount ?? 0,
        procedureCount: procedureCount ?? 0,
      };
    })
  );

  return { teams };
}
