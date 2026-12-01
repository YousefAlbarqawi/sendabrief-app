import { getAdminClient } from "@/lib/supabase/admin";
import type { MemberRole, TeamMemberRole } from "@/types/supabase";

export interface MemberContext {
  userId: string;
  role: MemberRole;
  /** Owner or Manager — full account-wide access, plus approval rights. */
  isOwnerOrAdmin: boolean;
  /** Owner, Manager, or Editor — full account-wide *visibility*, may or may not be able to approve. */
  isAccountWideViewer: boolean;
  /** Teams this user belongs to within the workspace. */
  teamIds: string[];
  /** This user's per-team role for each team they belong to (see teamIds). */
  teamRoles: Record<string, TeamMemberRole>;
  /** A regular member scoped to their team(s)' visible SOPs. */
  isTeamScoped: boolean;
  canUseApi: boolean;
  canShareWithClients: boolean;
  /** A member with neither API nor client-sharing access granted. */
  hasNoPermissions: boolean;
}

/**
 * Resolves a user's role, team memberships, and permission flags within a
 * workspace. Central source of truth for access decisions across server
 * actions and pages — always use this instead of re-deriving role/ownership
 * checks inline.
 */
export async function getMemberContext(
  workspaceId: string,
  userId: string
): Promise<MemberContext | null> {
  const admin = getAdminClient();

  const [{ data: member }, { data: workspaceTeams }] = await Promise.all([
    admin
      .from("workspace_members")
      .select("role, can_use_api, can_share_with_clients")
      .eq("workspace_id", workspaceId)
      .eq("user_id", userId)
      .maybeSingle(),
    admin.from("teams").select("id").eq("workspace_id", workspaceId),
  ]);

  if (!member) return null;

  const role = member.role;
  const isOwnerOrAdmin = role === "owner" || role === "manager";
  const isAccountWideViewer = isOwnerOrAdmin || role === "editor";

  const workspaceTeamIds = (workspaceTeams ?? []).map((t) => t.id);
  const teamIds: string[] = [];
  const teamRoles: Record<string, TeamMemberRole> = {};
  if (workspaceTeamIds.length > 0) {
    const { data: teamRows } = await admin
      .from("team_members")
      .select("team_id, role")
      .eq("user_id", userId)
      .in("team_id", workspaceTeamIds);
    for (const row of teamRows ?? []) {
      teamIds.push(row.team_id);
      teamRoles[row.team_id] = row.role;
    }
  }

  const isMember = role === "member";

  const canUseApi = isOwnerOrAdmin || member.can_use_api;
  const canShareWithClients = isOwnerOrAdmin || member.can_share_with_clients;

  return {
    userId,
    role,
    isOwnerOrAdmin,
    isAccountWideViewer,
    teamIds,
    teamRoles,
    isTeamScoped: isMember && teamIds.length > 0,
    canUseApi,
    canShareWithClients,
    hasNoPermissions: isMember && !canUseApi && !canShareWithClients,
  };
}

/**
 * Returns the set of SOP ids a member is allowed to see. `null` means "no
 * restriction — all workspace SOPs" (Owner/Manager/Editor, or a member not
 * scoped to any team — this fallback is deliberately left as-is even after
 * adding per-SOP grants below, so grants stay additive-only and never
 * reduce access for a member who isn't team-scoped).
 *
 * For a team-scoped member, visibility is the union of their teams' SOPs
 * (`team_sops`) and any SOPs individually granted to them (`sop_grants`) —
 * a grant lets an admin extend one team-scoped member's view to one extra
 * SOP without creating or joining a team for it.
 */
export async function getVisibleSopIds(
  ctx: MemberContext
): Promise<string[] | null> {
  if (!ctx.isTeamScoped) return null;

  const admin = getAdminClient();
  const [teamSopsResult, grantsResult] = await Promise.all([
    admin.from("team_sops").select("sop_id").in("team_id", ctx.teamIds),
    admin.from("sop_grants").select("sop_id").eq("user_id", ctx.userId),
  ]);

  const ids = new Set<string>();
  for (const row of teamSopsResult.data ?? []) ids.add(row.sop_id as string);
  for (const row of grantsResult.data ?? []) ids.add(row.sop_id as string);

  return Array.from(ids);
}
