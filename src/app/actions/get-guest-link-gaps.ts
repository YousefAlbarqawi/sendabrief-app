"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { extractSopLinkIdsFromContent } from "@/lib/sop-links";

export interface GuestLinkGap {
  id: string;
  title: string;
}

export interface GetGuestLinkGapsResult {
  gaps?: GuestLinkGap[];
  error?: string;
}

/**
 * SOPs that the assigned SOP links to but that this guest has no task for.
 *
 * A guest has no account and no library: the only SOPs they can open are the
 * ones assigned to them, so a link to anything else is inert text in the
 * middle of the procedure they were asked to follow.
 */
export async function getGuestLinkGaps(
  sopId: string,
  guestMemberId: string
): Promise<GetGuestLinkGapsResult> {
  const supabase = await createClient();

  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or a manager can assign tasks." };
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

  const { data: theirTasks } = await admin
    .from("guest_task_assignments")
    .select("sop_id")
    .eq("guest_member_id", guestMemberId)
    .is("revoked_at", null);

  const assigned = new Set((theirTasks ?? []).map((row) => row.sop_id));
  const missingIds = targetIds.filter((id) => !assigned.has(id));
  if (missingIds.length === 0) return { gaps: [] };

  const { data: sops } = await admin
    .from("sops")
    .select("id, title")
    .eq("workspace_id", workspaceId)
    .in("id", missingIds)
    .order("title");

  return { gaps: (sops ?? []).map((row) => ({ id: row.id, title: row.title })) };
}
