"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { applySopUpdate, applySopCreate } from "@/lib/apply-sop-update";
import { canApproveSop } from "@/lib/sop-permissions";
import type { SopDraft } from "@/features/sop-generator/types";
import type { SopGrantRole } from "@/types/supabase";

export interface ApproveSopDraftResult {
  success?: boolean;
  error?: string;
}

export async function approveSopDraft(draftId: string): Promise<ApproveSopDraftResult> {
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
    .select("*")
    .eq("id", draftId)
    .eq("workspace_id", workspaceId)
    .single();

  if (draftError || !draftRow) return { error: "Draft not found." };
  if (draftRow.status !== "pending") return { error: "This draft has already been reviewed." };
  if (draftRow.submitted_by === user.id) {
    return { error: "You can't approve changes you submitted yourself. Ask another approver to review this." };
  }

  const existingSopId = draftRow.sop_id;

  const sopTeamIds: string[] = [];
  let grantRole: SopGrantRole | null = null;
  if (existingSopId !== null) {
    const [{ data: sopTeams }, { data: grantRow }] = await Promise.all([
      supabase.from("team_sops").select("team_id").eq("sop_id", existingSopId),
      supabase.from("sop_grants").select("role").eq("sop_id", existingSopId).eq("user_id", user.id).maybeSingle(),
    ]);
    sopTeamIds.push(...(sopTeams ?? []).map((row) => row.team_id));
    grantRole = grantRow?.role ?? null;
  }

  if (!canApproveSop(ctx, sopTeamIds, grantRole)) {
    return { error: "You don't have permission to approve this draft." };
  }

  const draft: SopDraft = {
    title: draftRow.title,
    trigger: draftRow.trigger,
    steps: draftRow.steps,
    roles: draftRow.roles,
    notes: draftRow.notes,
    definitions: draftRow.definitions,
    inputType: draftRow.input_type,
    rawContent: "",
    unattachedMedia: draftRow.unattached_media,
  };

  if (existingSopId === null) {
    const admin = getAdminClient();
    const createResult = await applySopCreate(admin, workspaceId, draft);
    if (createResult.error) return { error: createResult.error };
  } else {
    const applyResult = await applySopUpdate(supabase, workspaceId, existingSopId, draft, user.id);
    if (applyResult.error) return { error: applyResult.error };
  }

  // sop_drafts has no RLS UPDATE policy for authenticated users by design
  // (see migration 035) - only the service-role client can mark a draft
  // reviewed. Using the session-bound `supabase` client here would silently
  // match zero rows (no error, no effect) instead of actually updating.
  const { error: updateError } = await getAdminClient()
    .from("sop_drafts")
    .update({ status: "approved", reviewed_by: user.id, reviewed_at: new Date().toISOString() })
    .eq("id", draftId);

  if (updateError) return { error: "Draft applied, but failed to mark as approved." };

  return { success: true };
}
