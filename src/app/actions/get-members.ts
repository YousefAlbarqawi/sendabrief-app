"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import type { MemberRole } from "@/types/supabase";

export interface MemberRecord {
  id: string;
  user_id: string;
  role: MemberRole;
  joined_at: string;
  email: string;
  /**
   * The member's own name, when they have one. Null for accounts created
   * before the signup name field, which the UI renders by falling back to the
   * email prefix.
   */
  name: string | null;
  can_use_api: boolean;
  can_share_with_clients: boolean;
  /** True when this member was added via a team-specific invite (scoped access). */
  isTeamScoped: boolean;
  /** Names of the teams this member belongs to, if any. */
  teamNames: string[];
  /** True when this member has neither API nor client-sharing access - the default for a freshly team-invited member until an owner/Manager grants one. */
  hasNoPermissions: boolean;
}

export interface PendingInvite {
  id: string;
  email: string;
  token: string;
  expires_at: string;
}

export interface GetMembersResult {
  members?: MemberRecord[];
  pendingInvites?: PendingInvite[];
  error?: string;
}

function adminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

function isRegularMember(role: MemberRole): boolean {
  return role === "member";
}

export async function getMembers(): Promise<GetMembersResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const admin = adminClient();

  // Admin client required - RLS restricts workspace_members reads to my_workspace_id(),
  // which won't match when the user has switched to a different workspace.
  const { data: rows, error: membersError } = await admin
    .from("workspace_members")
    .select("id, user_id, role, joined_at, can_use_api, can_share_with_clients")
    .eq("workspace_id", workspaceId as string)
    .order("joined_at", { ascending: true });

  if (membersError || !rows) return { error: "Failed to load members." };

  // Determine which users are on any team in this workspace, so the UI can
  // flag team-scoped members (their visibility is limited to their team's SOPs).
  const { data: workspaceTeams } = await admin
    .from("teams")
    .select("id, name")
    .eq("workspace_id", workspaceId as string);
  const workspaceTeamIds = (workspaceTeams ?? []).map((t) => t.id);
  const teamNameById = new Map((workspaceTeams ?? []).map((t) => [t.id, t.name]));

  let scopedUserIds = new Set<string>();
  const teamNamesByUserId = new Map<string, string[]>();
  if (workspaceTeamIds.length > 0) {
    const { data: teamMemberRows } = await admin
      .from("team_members")
      .select("user_id, team_id")
      .in("team_id", workspaceTeamIds);
    scopedUserIds = new Set((teamMemberRows ?? []).map((r) => r.user_id));
    for (const row of teamMemberRows ?? []) {
      const teamName = teamNameById.get(row.team_id);
      if (!teamName) continue;
      const existing = teamNamesByUserId.get(row.user_id);
      if (existing) existing.push(teamName);
      else teamNamesByUserId.set(row.user_id, [teamName]);
    }
  }

  // Fetch emails and names from auth.users via service role. The name rides
  // along in user_metadata on the response this already fetched, so surfacing
  // it costs no extra round trip and needs no schema change.
  const members: MemberRecord[] = await Promise.all(
    rows.map(async (row) => {
      const { data: { user: u } } = await admin.auth.admin.getUserById(row.user_id);
      return {
        id: row.id,
        user_id: row.user_id,
        role: row.role,
        joined_at: row.joined_at,
        email: u?.email ?? row.user_id,
        name: (u?.user_metadata?.full_name as string | undefined)?.trim() || null,
        can_use_api: row.can_use_api,
        can_share_with_clients: row.can_share_with_clients,
        isTeamScoped: isRegularMember(row.role) && scopedUserIds.has(row.user_id),
        teamNames: teamNamesByUserId.get(row.user_id) ?? [],
        hasNoPermissions: isRegularMember(row.role) && !row.can_use_api && !row.can_share_with_clients,
      };
    })
  );

  // Pending invites (not accepted, not expired)
  const { data: invites } = await admin
    .from("invitations")
    .select("id, email, token, expires_at")
    .eq("workspace_id", workspaceId as string)
    .is("accepted_at", null)
    .gte("expires_at", new Date().toISOString())
    .order("expires_at", { ascending: true });

  return {
    members,
    pendingInvites: (invites ?? []) as PendingInvite[],
  };
}
