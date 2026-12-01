"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext, getVisibleSopIds } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";

export interface SopBacklink {
  id: string;
  title: string;
}

export interface GetSopBacklinksResult {
  backlinks?: SopBacklink[];
  error?: string;
}

/**
 * The SOPs that link *to* this one. Powers the "Linked from" panel and the
 * warning shown before deleting a SOP other procedures depend on.
 *
 * Filtered by the caller's own visibility: a team-scoped member should not
 * learn the titles of SOPs they cannot open just because those SOPs happen
 * to point at one they can.
 */
export async function getSopBacklinks(sopId: string): Promise<GetSopBacklinksResult> {
  const supabase = await createClient();

  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx) return { error: "Could not determine workspace." };

  const admin = getAdminClient();
  const { data: linkRows } = await admin
    .from("sop_links")
    .select("source_sop_id")
    .eq("workspace_id", workspaceId)
    .eq("target_sop_id", sopId);

  const sourceIds = (linkRows ?? []).map((row) => row.source_sop_id);
  if (sourceIds.length === 0) return { backlinks: [] };

  const visibleSopIds = await getVisibleSopIds(ctx);
  const allowedIds =
    visibleSopIds === null ? sourceIds : sourceIds.filter((id) => visibleSopIds.includes(id));
  if (allowedIds.length === 0) return { backlinks: [] };

  const { data: sops } = await admin
    .from("sops")
    .select("id, title")
    .eq("workspace_id", workspaceId)
    .in("id", allowedIds)
    .order("title");

  return { backlinks: (sops ?? []).map((row) => ({ id: row.id, title: row.title })) };
}
