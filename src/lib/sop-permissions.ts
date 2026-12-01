import type { MemberContext } from "@/lib/get-member-context";
import type { TeamMemberRole, SopGrantRole } from "@/types/supabase";

/**
 * Team-role-based edit/approve gating for a specific SOP: per-team
 * Manager/Member/Read Only, plus the account-wide Owner/Manager/Editor
 * override (they bypass team scoping entirely).
 *
 * `sopTeamIds` — the teams this SOP currently belongs to (via team_sops).
 * When a member belongs to more than one of those teams with different
 * per-team roles, the most permissive role wins.
 */
function mostPermissiveTeamRole(
  ctx: MemberContext,
  sopTeamIds: string[]
): TeamMemberRole | null {
  const overlapping = sopTeamIds.filter((id) => ctx.teamIds.includes(id));
  if (overlapping.length === 0) return null;

  const roles = overlapping.map((id) => ctx.teamRoles[id]);
  if (roles.includes("manager")) return "manager";
  if (roles.includes("member")) return "member";
  return "read_only";
}

/**
 * Can this user approve a draft (or edit live-instant, bypassing drafts)
 * for this SOP? Either an eligible team role (per-team Manager) or an
 * individual per-SOP grant (`sop_grants.role === "manager"`) is sufficient —
 * grants are additive on top of team access, not a replacement for it.
 */
export function canApproveSop(
  ctx: MemberContext,
  sopTeamIds: string[],
  grantRole: SopGrantRole | null = null
): boolean {
  if (ctx.isOwnerOrAdmin) return true;
  if (ctx.role !== "member") return false;
  if (mostPermissiveTeamRole(ctx, sopTeamIds) === "manager") return true;
  return grantRole === "manager";
}

/**
 * Can this user create a draft edit for this SOP at all? Same
 * additive-grant shape as `canApproveSop` — a "read_only" grant
 * deliberately does *not* satisfy this (it only makes the SOP visible via
 * `getVisibleSopIds`, it doesn't unlock editing).
 */
export function canEditSop(
  ctx: MemberContext,
  sopTeamIds: string[],
  grantRole: SopGrantRole | null = null
): boolean {
  if (ctx.isAccountWideViewer) return true;
  if (ctx.role !== "member") return false;
  const teamRole = mostPermissiveTeamRole(ctx, sopTeamIds);
  if (teamRole === "manager" || teamRole === "member") return true;
  return grantRole === "manager" || grantRole === "editor";
}
