import { getAdminClient } from "@/lib/supabase/admin";
import type { ResolvedSopLink, SopLinkResolutions } from "@/lib/sop-links";

/**
 * Decides, for one reader, where each SOP link in a document should point.
 *
 * Every surface that renders SOP content answers this differently, and the
 * differences are access decisions, not formatting:
 *
 *   member  - a signed-in workspace member. A team-scoped member only sees
 *             their own teams' SOPs, so a link to another team's SOP is inert
 *             for them even though the author could see it when writing it.
 *   share   - a public share link. A link resolves only if the *target* has
 *             its own share link. Auto-issuing one would publish a document
 *             the owner never chose to publish.
 *   embed   - same rule, but the link stays inside the iframe (/embed/...)
 *             so a reader is not thrown out of the host page.
 *   client  - a client portal token. Resolves only within the SOPs that token
 *             is scoped to, and opens in the portal's own panel.
 *   export  - PDF/Word. Only shared targets can be reached from a file that
 *             has left the app, as an absolute URL.
 *
 * Anything a reader cannot reach comes back as "blocked" and is rendered as
 * plain text by applySopLinkResolution. A target that no longer exists comes
 * back as "missing".
 */
export type SopLinkViewer =
  | {
      kind: "member";
      workspaceId: string;
      /** From getVisibleSopIds: null means "no restriction". */
      visibleSopIds: string[] | null;
    }
  | { kind: "share"; workspaceId: string }
  | { kind: "embed"; workspaceId: string }
  | { kind: "client"; workspaceId: string; visibleSopIds: string[] }
  | {
      kind: "task";
      workspaceId: string;
      /** Task token per SOP this guest has a live assignment for. */
      taskTokenBySopId: Record<string, string>;
    }
  | { kind: "export"; workspaceId: string; baseUrl: string };

interface TargetRow {
  id: string;
  title: string;
  share_token: string | null;
  workspace_id: string;
}

export async function resolveSopLinks(
  targetIds: string[],
  viewer: SopLinkViewer
): Promise<SopLinkResolutions> {
  const unique = Array.from(new Set(targetIds.filter(Boolean)));
  if (unique.length === 0) return {};

  const { data } = await getAdminClient()
    .from("sops")
    .select("id, title, share_token, workspace_id")
    .in("id", unique);

  const rows = (data ?? []) as TargetRow[];
  const byId = new Map(rows.map((row) => [row.id, row]));

  const resolutions: SopLinkResolutions = {};
  for (const id of unique) {
    const row = byId.get(id);
    // A row in another workspace is treated exactly like a row that does not
    // exist: the reader learns nothing either way.
    resolutions[id] =
      !row || row.workspace_id !== viewer.workspaceId ? { mode: "missing" } : resolveOne(row, viewer);
  }
  return resolutions;
}

function resolveOne(row: TargetRow, viewer: SopLinkViewer): ResolvedSopLink {
  switch (viewer.kind) {
    case "member": {
      const allowed = viewer.visibleSopIds === null || viewer.visibleSopIds.includes(row.id);
      return allowed
        ? { mode: "link", url: `/dashboard/sops/${row.id}`, title: row.title }
        : { mode: "blocked", requestable: true };
    }
    case "share":
      return row.share_token
        ? { mode: "link", url: `/share/${row.share_token}`, title: row.title }
        : { mode: "blocked" };
    case "embed":
      return row.share_token
        ? { mode: "link", url: `/embed/${row.share_token}`, title: row.title }
        : { mode: "blocked" };
    case "client":
      return viewer.visibleSopIds.includes(row.id)
        ? { mode: "link", url: `?sop=${row.id}`, title: row.title }
        : { mode: "blocked" };
    case "task": {
      // A guest reaches a SOP only through a task assigned to them, so a link
      // resolves only to another SOP they were assigned. Their own task link
      // for it, never a share link: a task carries a completion action and an
      // expiry that a share link does not.
      const token = viewer.taskTokenBySopId[row.id];
      return token
        ? { mode: "link", url: `/task/${token}`, title: row.title }
        : { mode: "blocked" };
    }
    case "export":
      return row.share_token
        ? {
            mode: "link",
            url: `${viewer.baseUrl}/share/${row.share_token}`,
            title: row.title,
            external: true,
          }
        : { mode: "blocked" };
  }
}

/** Absolute origin for links that leave the app (exports). */
export function appBaseUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL ?? "https://sendabrief.com";
}
