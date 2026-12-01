import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getAuthedUser } from "@/lib/require-auth";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getSops } from "@/app/actions/get-sops";
import { getTeams } from "@/app/actions/get-teams";
import { getMemberContext } from "@/lib/get-member-context";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { createClient } from "@/lib/supabase/server";
import { displayName } from "@/lib/display-name";
import {
  ROLE_OPTIONS,
  parseRole,
  suggestionsForRole,
  departmentForRole,
} from "@/features/onboarding/roles";
import type { OnboardingRole, ProcessSuggestion } from "@/features/onboarding/roles";
import WelcomeClient from "@/features/onboarding/components/WelcomeClient";

export const metadata: Metadata = {
  title: "Get started",
  robots: { index: false, follow: false },
};

interface WelcomePageProps {
  /** `claimed` carries the SOP id parked on /try and claimed at signup. Set
   *  by the /claim route, which routes here rather than straight to the SOP
   *  so these visitors get the role question too.
   *
   *  `sessionId` carries a finished screen recording. The extension sends it
   *  here, instead of to the standalone recording page, whenever the app tells
   *  it to: see lib/recording-review-path.ts. */
  searchParams: Promise<{ claimed?: string; sessionId?: string }>;
}

/**
 * Post-signup onboarding.
 *
 * A real page at a real URL, not a modal over the dashboard. Three reasons:
 * the back button works, the resume card and the stall email can link to it,
 * and there is no way to end up trapped behind an overlay whose close button
 * failed to render.
 *
 * Everyone who should not be here is redirected to the dashboard rather than
 * shown an explanation, because for all of them the dashboard is the correct
 * destination and a page saying "this is not for you" would just be a wall.
 */
export default async function WelcomePage({ searchParams }: WelcomePageProps): Promise<JSX.Element> {
  const { claimed, sessionId } = await searchParams;

  const user = await getAuthedUser();
  if (!user) redirect("/login");

  const { workspace } = await getWorkspace();
  if (!workspace) redirect("/no-workspace");

  // Onboarding belongs to the person setting up the workspace. Someone who
  // accepted an invitation into an existing workspace is joining a library
  // that already exists, and asking them which function they run would imply
  // the answer changes something for them. It does not.
  if (workspace.owner_id !== user.id) redirect("/dashboard");

  const supabase = await createClient();
  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  const ctx = workspaceId ? await getMemberContext(workspaceId, user.id) : null;
  // A role that cannot create SOPs would be walked to a wall by step 2.
  if (!ctx?.isAccountWideViewer) redirect("/dashboard");

  const { sops = [] } = await getSops();

  // Reality beats the stored flags, in both directions. Someone with a
  // library does not need a first-SOP flow whatever the columns say, and the
  // claim variant is the one case where having a SOP is expected.
  const claimedSop = claimed ? sops.find((s) => s.id === claimed) ?? null : null;
  if (!claimedSop && (sops.length > 0 || workspace.onboarding_completed_at)) {
    redirect("/dashboard");
  }

  const role = parseRole(workspace.onboarding_role);

  // Resolved on the server for every role, rather than letting the client
  // compute them. `suggestionsForRole` reads the whole template library, and
  // importing that into a client component would ship 20 full procedures to
  // the browser to display 5 titles. This is 35 short strings.
  const suggestionsByRole = {
    fallback: suggestionsForRole(null),
    ...Object.fromEntries(ROLE_OPTIONS.map((r) => [r.id, suggestionsForRole(r.id)])),
  } as Record<OnboardingRole | "fallback", ProcessSuggestion[]>;

  const departmentByRole = Object.fromEntries(
    ROLE_OPTIONS.map((r) => [r.id, departmentForRole(r.id) ?? null])
  ) as Record<OnboardingRole, string | null>;

  // Step 3 hosts the real inputs on this page, so it needs what those inputs
  // needed from their own routes: the plan (the duplicate-conflict modal is
  // plan-aware) and the team list (the manual intake assigns an owner). A
  // fresh workspace usually has neither a second team nor a conflict, but
  // "usually" is not a reason for the third screen to behave differently from
  // the page it replaced.
  const { teams = [] } = await getTeams();

  return (
    <WelcomeClient
      plan={workspace.plan ?? "free"}
      teams={teams}
      // Not validated here. The recording step imports it through
      // getRecordingSession, which is already scoped to the caller, so a
      // guessed id fails there rather than being trusted because it survived
      // a check on this page.
      recordingSessionId={sessionId?.trim() || null}
      firstName={displayName(
        (user.user_metadata?.full_name as string | undefined) ?? null,
        user.email
      ).split(" ")[0]}
      variant={claimedSop ? "claim" : "cold"}
      claimedSopId={claimedSop?.id ?? null}
      claimedSopTitle={claimedSop?.title ?? null}
      initialRole={role}
      suggestionsByRole={suggestionsByRole}
      departmentByRole={departmentByRole}
      resuming={!claimedSop && !!workspace.onboarding_started_at}
    />
  );
}
