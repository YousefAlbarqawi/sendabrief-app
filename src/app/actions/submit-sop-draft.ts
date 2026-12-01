"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { applySopUpdate } from "@/lib/apply-sop-update";
import { canApproveSop, canEditSop } from "@/lib/sop-permissions";
import { getPlanLimits } from "@/lib/plan-gates";
import type { SopDraft } from "@/features/sop-generator/types";
import { stripJsonbUnsafe } from "@/lib/jsonb-safe";

export interface SubmitSopDraftResult {
  /** true when the caller could approve, so the change applied immediately instead of going to review. */
  appliedDirectly?: boolean;
  draftId?: string;
  error?: string;
}

/**
 * Entry point for saving an SOP edit. Callers who can approve (Owner/Manager,
 * or a team Manager for this SOP) get an instant
 * live update, same as before. Everyone else who can still edit (team
 * Member) gets a pending sop_drafts row instead, held for review.
 */
export async function submitSopDraft(
  sopId: string,
  draft: SopDraft
): Promise<SubmitSopDraftResult> {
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

  const [{ data: sopTeams }, { data: sopRow }, { data: grantRow }] = await Promise.all([
    supabase.from("team_sops").select("team_id").eq("sop_id", sopId),
    supabase.from("sops").select("require_review").eq("id", sopId).maybeSingle(),
    supabase.from("sop_grants").select("role").eq("sop_id", sopId).eq("user_id", user.id).maybeSingle(),
  ]);
  const sopTeamIds = (sopTeams ?? []).map((row) => row.team_id);
  const grantRole = grantRow?.role ?? null;

  if (canApproveSop(ctx, sopTeamIds, grantRole) && !sopRow?.require_review) {
    const result = await applySopUpdate(supabase, workspaceId, sopId, draft, user.id);
    if (result.error) return { error: result.error };
    return { appliedDirectly: true };
  }

  if (!canEditSop(ctx, sopTeamIds, grantRole)) {
    return { error: "You don't have permission to edit this procedure." };
  }

  // Past this point the edit is held for review rather than applied, which is
  // the Pro draft approval workflow. Checked server-side because this action
  // is reachable directly.
  const { data: workspaceRow } = await supabase
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .maybeSingle();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").draftApproval) {
    return { error: "Draft approval is available on the Sendabrief Pro plan." };
  }

  const { data: sop } = await supabase
    .from("sops")
    .select("id")
    .eq("id", sopId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (!sop) return { error: "SOP not found." };

  const { data: inserted, error: insertError } = await supabase
    .from("sop_drafts")
    // Sanitised like every other draft write. See src/lib/jsonb-safe.ts.
    .insert(
      stripJsonbUnsafe({
        sop_id: sopId,
        workspace_id: workspaceId,
        title: draft.title,
        trigger: draft.trigger,
        steps: draft.steps,
        roles: draft.roles,
        notes: draft.notes,
        definitions: draft.definitions,
        input_type: draft.inputType,
        unattached_media: draft.unattachedMedia ?? [],
        submitted_by: user.id,
      })
    )
    .select("id")
    .single();

  if (insertError || !inserted) return { error: "Failed to submit draft for review." };

  return { draftId: inserted.id };
}
