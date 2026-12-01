"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { canApproveSop } from "@/lib/sop-permissions";
import type { SopGrantRole } from "@/types/supabase";

export interface RejectSopDraftResult {
  success?: boolean;
  error?: string;
}

export async function rejectSopDraft(
  draftId: string,
  reviewNote?: string
): Promise<RejectSopDraftResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return { error: "You must be signed in." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx) return { error: "Could not determine workspace." };

  const { data: draftRow, error: draftError } = await supabase
    .from("sop_drafts")
    .select("sop_id, status")
    .eq("id", draftId)
    .eq("workspace_id", workspaceId)
    .single();

  if (draftError || !draftRow) return { error: "Draft not found." };
  if (draftRow.status !== "pending") return { error: "This draft has already been reviewed." };

  const sopTeamIds: string[] = [];
  let grantRole: SopGrantRole | null = null;
  if (draftRow.sop_id !== null) {
    const [{ data: sopTeams }, { data: grantRow }] = await Promise.all([
      supabase.from("team_sops").select("team_id").eq("sop_id", draftRow.sop_id),
      supabase.from("sop_grants").select("role").eq("sop_id", draftRow.sop_id).eq("user_id", user.id).maybeSingle(),
    ]);
    sopTeamIds.push(...(sopTeams ?? []).map((row) => row.team_id));
    grantRole = grantRow?.role ?? null;
  }

  if (!canApproveSop(ctx, sopTeamIds, grantRole)) {
    return { error: "You don't have permission to reject this draft." };
  }

  // sop_drafts has no RLS UPDATE policy for authenticated users by design
  // (see migration 035) - only the service-role client can mark a draft
  // reviewed. Using the session-bound `supabase` client here would silently
  // match zero rows (no error, no effect) instead of actually updating.
  const { error } = await getAdminClient()
    .from("sop_drafts")
    .update({
      status: "rejected",
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
      review_note: reviewNote?.trim() || null,
    })
    .eq("id", draftId);

  if (error) return { error: "Failed to reject draft." };

  return { success: true };
}
