"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext, getVisibleSopIds } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { extractSopLinkIdsFromContent } from "@/lib/sop-links";

export interface MemberLinkGap {
  id: string;
  title: string;
}

export interface GetMemberLinkGapsResult {
  gaps?: MemberLinkGap[];
  error?: string;
}

/**
 * SOPs that this SOP links to but that the given member still cannot open.
 *
 * Granting one person access to a procedure without the procedures it points
 * at leaves them reading inert text mid-step. Same problem as assigning a SOP
 * to a team, answered for one person instead.
 *
 * Reads the source SOP's own markup rather than the sop_links index, for the
 * same reason getLinkedSopStatus does: the index is derived state that can be
 * empty or stale, and a warning that silently does not appear is worse than
 * no warning.
 */
export async function getMemberLinkGaps(
  sopId: string,
  userId: string
): Promise<GetMemberLinkGapsResult> {
  const supabase = await createClient();

  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or a manager can manage SOP access." };
  }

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
  if (targetIds.length === 0) return { gaps: [] };

  // The other person's own visibility, not the caller's: an owner sees
  // everything, which is exactly why they cannot eyeball this themselves.
  const targetCtx = await getMemberContext(workspaceId, userId);
  if (!targetCtx) return { error: "That person isn't a member of this workspace." };

  const theirVisibleSopIds = await getVisibleSopIds(targetCtx);
  if (theirVisibleSopIds === null) return { gaps: [] };

  const missingIds = targetIds.filter((id) => !theirVisibleSopIds.includes(id));
  if (missingIds.length === 0) return { gaps: [] };

  const { data: sops } = await admin
    .from("sops")
    .select("id, title")
    .eq("workspace_id", workspaceId)
    .in("id", missingIds)
    .order("title");

  return { gaps: (sops ?? []).map((row) => ({ id: row.id, title: row.title })) };
}
