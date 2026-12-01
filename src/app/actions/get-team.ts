"use server";

import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";
import type { PendingInvite } from "@/app/actions/get-members";
import type { TeamMemberRole } from "@/types/supabase";
import { userLabel } from "@/lib/display-name";

export interface TeamMemberRow {
  teamMemberId: string;
  userId: string;
  email: string;
  /** Null for accounts created before the signup name field. */
  name: string | null;
  addedAt: string;
  role: TeamMemberRole;
}

export interface TeamProcedureRow {
  teamSopId: string;
  sopId: string;
  title: string;
  addedAt: string;
}

export interface TeamPendingDraftRow {
  id: string;
  sopId: string;
  sopTitle: string;
  /** Display label for the submitter: their name, or their email prefix. */
  submittedByLabel: string;
  submittedAt: string;
}

export interface TeamDetail {
  id: string;
  /** The requesting user's own id, so the client can disable self-targeting actions (e.g. can't remove/re-role yourself). */
  currentUserId: string;
  name: string;
  description: string | null;
  createdAt: string;
  members: TeamMemberRow[];
  procedures: TeamProcedureRow[];
  pendingInvites: PendingInvite[];
  pendingDrafts: TeamPendingDraftRow[];
  /** Whether the requesting user can delete this team or manage its procedures (owner/super manager only). */
  canManage: boolean;
  /** Whether the requesting user can rename/edit this team's description (owner/super manager, or a Team Manager of this team). */
  canEditTeam: boolean;
  /** Whether the requesting user can add/remove members and change their per-team role (owner/super manager, or a Team Manager of this team). */
  canManageMembers: boolean;
  /** Whether the requesting user is a plain workspace "member" scoped to their team(s) — they have no workspace-wide Teams list to go back to. */
  isTeamScopedMember: boolean;
}

export interface GetTeamResult {
  team?: TeamDetail;
  error?: string;
}

function adminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function getTeam(teamId: string): Promise<GetTeamResult> {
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

  const { data: team, error: teamError } = await admin
    .from("teams")
    .select("id, name, description, created_at, workspace_id")
    .eq("id", teamId)
    .single();

  if (teamError || !team || team.workspace_id !== workspaceId) {
    return { error: "Team not found." };
  }

  // Team-scoped members may only view a team they belong to.
  if (ctx.isTeamScoped && !ctx.teamIds.includes(teamId)) {
    return { error: "Team not found." };
  }

  const canManageMembers = ctx.isOwnerOrAdmin || ctx.teamRoles[teamId] === "manager";

  const [{ data: memberRows }, { data: sopRows }, { data: inviteRows }] = await Promise.all([
    admin.from("team_members").select("id, user_id, added_at, role").eq("team_id", teamId).order("added_at", { ascending: true }),
    admin
      .from("team_sops")
      .select("id, added_at, sops(id, title)")
      .eq("team_id", teamId)
      .order("added_at", { ascending: true }),
    canManageMembers
      ? admin
          .from("invitations")
          .select("id, email, token, expires_at")
          .eq("team_id", teamId)
          .is("accepted_at", null)
          .gte("expires_at", new Date().toISOString())
          .order("expires_at", { ascending: true })
      : Promise.resolve({ data: [] as PendingInvite[] }),
  ]);

  const members: TeamMemberRow[] = await Promise.all(
    (memberRows ?? []).map(async (row) => {
      const { data: { user: u } } = await admin.auth.admin.getUserById(row.user_id);
      return {
        teamMemberId: row.id,
        userId: row.user_id,
        email: u?.email ?? row.user_id,
        name: (u?.user_metadata?.full_name as string | undefined)?.trim() || null,
        addedAt: row.added_at,
        role: row.role,
      };
    })
  );

  const procedures: TeamProcedureRow[] = (sopRows ?? [])
    .filter((row): row is typeof row & { sops: { id: string; title: string } } => !!row.sops)
    .map((row) => ({
      teamSopId: row.id,
      sopId: row.sops.id,
      title: row.sops.title,
      addedAt: row.added_at,
    }));

  let pendingDrafts: TeamPendingDraftRow[] = [];
  if (canManageMembers && procedures.length > 0) {
    const sopIds = procedures.map((p) => p.sopId);
    const { data: draftRows } = await admin
      .from("sop_drafts")
      .select("id, sop_id, submitted_by, submitted_at")
      .in("sop_id", sopIds)
      .eq("status", "pending")
      .order("submitted_at", { ascending: true });

    if (draftRows && draftRows.length > 0) {
      const titleBySopId = new Map(procedures.map((p) => [p.sopId, p.title]));
      const { data: { users } } = await admin.auth.admin.listUsers({ perPage: 1000 });
      const labelById = new Map(users.map((u) => [u.id, userLabel(u)]));
      pendingDrafts = draftRows.map((row) => ({
        id: row.id,
        sopId: row.sop_id,
        sopTitle: titleBySopId.get(row.sop_id) ?? "Untitled",
        submittedByLabel: row.submitted_by ? (labelById.get(row.submitted_by) ?? "") : "",
        submittedAt: row.submitted_at,
      }));
    }
  }

  return {
    team: {
      id: team.id,
      currentUserId: user.id,
      name: team.name,
      description: team.description,
      createdAt: team.created_at,
      members,
      procedures,
      pendingInvites: (inviteRows ?? []) as PendingInvite[],
      pendingDrafts,
      canManage: ctx.isOwnerOrAdmin,
      canEditTeam: canManageMembers,
      canManageMembers,
      isTeamScopedMember: ctx.isTeamScoped,
    },
  };
}
