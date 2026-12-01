import { getAdminClient } from "@/lib/supabase/admin";

/** Where a recording lands when the person is anywhere past onboarding. */
const RECORDING_PAGE = "/dashboard/sops/new/recording";
/** Where it lands while onboarding is still running, so the flow is never
 *  interrupted by the same input on a different page. */
const ONBOARDING_PAGE = "/dashboard/welcome";

/**
 * The path the extension should open after a recording is uploaded.
 *
 * The extension used to hardcode `/dashboard/sops/new/recording`, which meant
 * someone who chose "Record my screen" inside onboarding was thrown out of the
 * flow at the one moment it was about to pay off: different page, different
 * chrome, and the input's full marketing explainer wrapped around a recording
 * they had already made.
 *
 * Deciding it here rather than in the extension is the whole point. The
 * extension ships through a Chrome Web Store review that can take days and
 * that a user has to accept an update for; this file ships when the app
 * deploys. Any future change of destination is a server change, and every
 * already-installed copy of the extension follows it the same day.
 *
 * Returns a path, never an absolute URL: the extension already knows which
 * host it is connected to (`apiBase`), and handing it a full URL from the
 * server would be an open-redirect shape for no benefit.
 *
 * Never throws. A failed lookup returns the normal recording page, which works
 * for everyone: the worst case is the pre-existing behaviour.
 */
export async function recordingReviewPath(
  sessionId: string,
  ctx: { userId: string | null; workspaceId: string | null; isAnonymous: boolean }
): Promise<string> {
  const qs = `?sessionId=${encodeURIComponent(sessionId)}`;

  // An anonymous capture has no account and no onboarding to be in the middle
  // of. Its landing page is /try, chosen by the extension itself, and this
  // function is not consulted for it.
  if (ctx.isAnonymous || !ctx.userId || !ctx.workspaceId) return `${RECORDING_PAGE}${qs}`;

  try {
    const admin = getAdminClient();

    const { data: workspace } = await admin
      .from("workspaces")
      .select("owner_id, onboarding_completed_at")
      .eq("id", ctx.workspaceId)
      .single();

    // The same three conditions /dashboard/welcome enforces on arrival. If any
    // of them fails, that page redirects to the dashboard and the sessionId
    // would be dropped on the floor, so sending them there would lose the
    // recording they just made.
    if (!workspace) return `${RECORDING_PAGE}${qs}`;
    if (workspace.owner_id !== ctx.userId) return `${RECORDING_PAGE}${qs}`;
    if (workspace.onboarding_completed_at) return `${RECORDING_PAGE}${qs}`;

    // Counted rather than read from `total_sops_created`, which is a lifetime
    // counter: someone who made a SOP and deleted it has a non-zero counter
    // and an empty library, and the welcome page decides on the library.
    const { count, error } = await admin
      .from("sops")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", ctx.workspaceId);

    if (error || (count ?? 0) > 0) return `${RECORDING_PAGE}${qs}`;

    return `${ONBOARDING_PAGE}${qs}`;
  } catch {
    return `${RECORDING_PAGE}${qs}`;
  }
}
