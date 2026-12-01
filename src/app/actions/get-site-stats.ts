import { getAdminClient } from "@/lib/supabase/admin";

/**
 * Not a Server Action. It is only ever called while rendering the homepage on
 * the server, and marking it "use server" published it as a callable action
 * endpoint for no reason.
 *
 * More importantly, the homepage now sets `revalidate`, so this runs when the
 * page is generated rather than on every request. It used to be awaited inside
 * the request path, where two `count: "exact"` queries (each a full COUNT(*))
 * had to come back from Supabase before a single byte of HTML was sent, to
 * decide whether to show a counter row that is hidden below the thresholds in
 * HomeHero anyway.
 */

export type SiteStats = {
  workspaceCount: number;
  sopCount: number;
};

export async function getSiteStats(): Promise<SiteStats> {
  try {
    const admin = getAdminClient();

    const [{ count: workspaceCount }, { count: sopCount }] = await Promise.all([
      admin.from("workspaces").select("*", { count: "exact", head: true }),
      admin.from("sops").select("*", { count: "exact", head: true }),
    ]);

    return {
      workspaceCount: workspaceCount ?? 0,
      sopCount: sopCount ?? 0,
    };
  } catch {
    return { workspaceCount: 0, sopCount: 0 };
  }
}
