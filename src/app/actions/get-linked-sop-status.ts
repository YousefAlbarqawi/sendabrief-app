"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext, getVisibleSopIds } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { extractSopLinkIdsFromContent } from "@/lib/sop-links";

export interface LinkedSopStatus {
  id: string;
  title: string;
  /** Whether this SOP has a share link of its own. */
  shared: boolean;
}

export interface GetLinkedSopStatusResult {
  targets?: LinkedSopStatus[];
  error?: string;
}

/**
 * The SOPs this one links to, and whether each is shared.
 *
 * Feeds the warning in the Share panel: a link only resolves on a share link
 * or embed if its target is shared too, and without this the author has no
 * way to find that out short of opening their own share link and reading it.
 *
 * Reads the SOP's own markup rather than the sop_links index. The index is
 * derived state rebuilt on save, so it is empty for any link written before
 * the index existed and stale for any save where the rebuild failed. A
 * warning that silently does not appear is worse than no warning, and the
 * anchors in the content are the thing that is actually true.
 */
export async function getLinkedSopStatus(sopId: string): Promise<GetLinkedSopStatusResult> {
  const supabase = await createClient();

  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx) return { error: "Could not determine workspace." };

  const admin = getAdminClient();
  const { data: source } = await admin
    .from("sops")
    .select("id, steps, notes, workspace_id")
    .eq("id", sopId)
    .maybeSingle();

  if (!source || source.workspace_id !== workspaceId) return { error: "SOP not found." };

  const targetIds = extractSopLinkIdsFromContent({
    steps: source.steps as { richText?: string | null }[],
    notes: source.notes,
  }).filter((id) => id !== sopId);
  if (targetIds.length === 0) return { targets: [] };

  // A team-scoped member is not told about targets they cannot see, even
  // though a SOP they can edit happens to link to them.
  const visibleSopIds = await getVisibleSopIds(ctx);
  const allowedIds =
    visibleSopIds === null ? targetIds : targetIds.filter((id) => visibleSopIds.includes(id));
  if (allowedIds.length === 0) return { targets: [] };

  const { data: sops } = await admin
    .from("sops")
    .select("id, title, share_token")
    .eq("workspace_id", workspaceId)
    .in("id", allowedIds)
    .order("title");

  return {
    targets: (sops ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      shared: !!row.share_token,
    })),
  };
}
