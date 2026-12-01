import { redirect } from "next/navigation";
import { getAuthedUser } from "@/lib/require-auth";
import { isAdmin } from "@/lib/require-admin";
import { getWorkspace } from "@/app/actions/get-workspace";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { DashboardShell } from "@/features/dashboard/components/DashboardShell";
import type { PlanTier } from "@/types/supabase";

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export default async function DashboardLayout({ children }: DashboardLayoutProps): Promise<JSX.Element> {
  const user = await getAuthedUser();

  if (!user) redirect("/login");

  const userEmail = user.email ?? "";
  // Set at signup, or supplied automatically by Google's OAuth profile.
  const userName = (user.user_metadata?.full_name as string | undefined)?.trim() || null;

  const { workspace, error: workspaceError } = await getWorkspace();
  if (!workspace) {
    if (!workspaceError || workspaceError === "Could not determine workspace.") {
      redirect("/no-workspace");
    }
  }

  const plan: PlanTier = workspace?.plan ?? "free";

  // A team-scoped member belonging to exactly one team has nothing to pick
  // from on /dashboard/team - that page just redirects them to it. Link the
  // sidebar tab straight to their team page so that hop never happens.
  const supabase = await createClient();
  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  const ctx = workspaceId ? await getMemberContext(workspaceId, user.id) : null;
  const teamHref =
    ctx?.isTeamScoped && ctx.teamIds.length === 1
      ? `/dashboard/team/teams/${ctx.teamIds[0]}`
      : "/dashboard/team";

  // Resolved on the server so the client only ever receives a boolean, never
  // the list of admin addresses.
  const admin = await isAdmin();

  return (
    <DashboardShell
      plan={plan}
      userEmail={userEmail}
      userName={userName}
      isAdmin={admin}
      teamHref={teamHref}
    >
      {children}
    </DashboardShell>
  );
}
