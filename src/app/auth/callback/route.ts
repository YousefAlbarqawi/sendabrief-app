import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ONBOARDING_DESTINATION } from "@/features/auth/onboarding-handoff";

/**
 * Where a session lands when the link that created it named no destination.
 *
 * Google is the case that matters: the button is the same on /login and
 * /signup, so nothing upstream knows whether this is a first arrival or the
 * hundredth, and sending everyone to /dashboard meant a Google signup never
 * saw onboarding at all. The workspace answers the question instead: an owner
 * who has not finished onboarding is still setting up, whatever route they
 * took to get here. Anyone else goes straight to the dashboard.
 *
 * The check deliberately stops at ownership and the completion stamp. The
 * welcome page re-derives the rest (an existing library, a viewer-only role)
 * and redirects to /dashboard itself, so a wrong guess here costs one extra
 * redirect rather than showing onboarding to someone past it.
 */
async function defaultDestination(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "/dashboard";

  const { data: workspaceId } = await supabase.rpc("my_workspace_id");
  if (!workspaceId) return "/dashboard";

  const { data: workspace } = await supabase
    .from("workspaces")
    .select("owner_id, onboarding_completed_at")
    .eq("id", workspaceId as string)
    .single();

  if (!workspace) return "/dashboard";
  if (workspace.owner_id !== user.id) return "/dashboard";
  if (workspace.onboarding_completed_at) return "/dashboard";

  return ONBOARDING_DESTINATION;
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      // An explicit `next` always wins: an invitation, a parked draft, or a
      // password reset has somewhere specific to be, and onboarding is not it.
      const destination = next ?? (await defaultDestination(supabase));
      return NextResponse.redirect(`${origin}${destination}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
