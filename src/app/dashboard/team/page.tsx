import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getTeams } from "@/app/actions/get-teams";
import { getMembers } from "@/app/actions/get-members";
import { getPendingDrafts } from "@/app/actions/get-pending-drafts";
import { getGuestMembers } from "@/app/actions/get-guest-members";
import { TeamsListClient } from "@/features/settings/components/TeamsListClient";
import { TeamsListSkeleton } from "@/features/settings/components/TeamsListSkeleton";
import { TeamAreaTabs } from "./TeamAreaTabs";
import { getPlanLimits } from "@/lib/plan-gates";
import styles from "./team.module.css";

export const metadata: Metadata = { title: "Team" };

async function TeamData(): Promise<JSX.Element> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const workspaceId = user ? await getActiveWorkspaceId(supabase, user.id) : null;
  const ctx = user && workspaceId ? await getMemberContext(workspaceId, user.id) : null;

  const workspacePlan = workspaceId
    ? ((await supabase.from("workspaces").select("plan").eq("id", workspaceId).maybeSingle()).data?.plan ??
        "free")
    : "free";
  const canUseTeams = getPlanLimits(workspacePlan).teams;

  // On a plan without teams this area becomes a locked preview rather than a
  // bare upgrade card: the Members tab still lists the real workspace (which
  // is where the 1-seat limit is actually felt), and the controls that would
  // spend a seat or create a team are LockedAction stand-ins. getTeams is
  // plan-gated and would just error here, so it is skipped entirely.
  const teamsResult = canUseTeams ? await getTeams() : { teams: [] };

  if (teamsResult.error) {
    return (
      <p style={{ fontSize: "0.875rem", color: "var(--muted-foreground)" }}>
        {teamsResult.error}
      </p>
    );
  }

  const teams = teamsResult.teams ?? [];

  // Team-scoped members belong to exactly one team in the common case,
  // so send them straight to it instead of a "create team" oriented list.
  if (ctx?.isTeamScoped && teams.length === 1) {
    redirect(`/dashboard/team/teams/${teams[0].id}`);
  }

  // Only owner/admin get the workspace-wide "Members" tab (invite, roles,
  // per-member API/client-sharing permissions). Everyone else just sees teams.
  if (!ctx?.isOwnerOrAdmin || !user) {
    return <TeamsListClient teams={teams} canManage={!!ctx?.isOwnerOrAdmin} canUseTeams={canUseTeams} />;
  }

  // Guests and pending drafts are their own Pro features, and both are empty
  // on Free. Their tabs stay hidden rather than joining the locked preview:
  // an empty tab for a workflow that cannot exist in a one-person workspace
  // adds clutter without making the case for anything.
  const [membersResult, pendingDraftsResult, guestsResult] = await Promise.all([
    getMembers(),
    canUseTeams ? getPendingDrafts() : Promise.resolve({ drafts: [] }),
    canUseTeams ? getGuestMembers() : Promise.resolve({ guests: [] }),
  ]);

  return (
    <TeamAreaTabs
      teams={teams}
      members={membersResult.members ?? []}
      pendingInvites={membersResult.pendingInvites ?? []}
      pendingDrafts={pendingDraftsResult.drafts ?? []}
      guests={guestsResult.guests ?? []}
      isOwnerOrAdmin={ctx.isOwnerOrAdmin}
      isWorkspaceOwner={ctx.role === "owner"}
      currentUserId={user.id}
      canUseTeams={canUseTeams}
    />
  );
}

export default function TeamPage(): JSX.Element {
  return (
    <div className={styles.container}>
      <div className={styles.heading}>
        <h1 className={styles.title}>Team</h1>
        <p className={styles.subtitle}>
          Organize your team into groups to control who sees which procedures.
        </p>
      </div>
      <Suspense fallback={<TeamsListSkeleton />}>
        <TeamData />
      </Suspense>
    </div>
  );
}
