"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { applySopUpdate } from "@/lib/apply-sop-update";
import { canApproveSop } from "@/lib/sop-permissions";
import type { SopDraft } from "@/features/sop-generator/types";

export interface UpdateSopWithVersionResult {
  id?: string;
  error?: string;
}

/**
 * Direct, live-instant SOP update - only for callers who can approve
 * (Owner/Manager/Editor, or a team Manager for this SOP's
 * team). Everyone else must go through submitSopDraft instead, see
 * submit-sop-draft.ts.
 */
export async function updateSopWithVersion(
  sopId: string,
  draft: SopDraft
): Promise<UpdateSopWithVersionResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "You must be signed in to update a SOP." };
  }

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) {
    return { error: "Could not determine workspace." };
  }

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx) {
    return { error: "Could not determine workspace." };
  }

  const [{ data: sopTeams }, { data: sopRow }, { data: grantRow }] = await Promise.all([
    supabase.from("team_sops").select("team_id").eq("sop_id", sopId),
    supabase.from("sops").select("require_review").eq("id", sopId).maybeSingle(),
    supabase.from("sop_grants").select("role").eq("sop_id", sopId).eq("user_id", user.id).maybeSingle(),
  ]);
  const sopTeamIds = (sopTeams ?? []).map((row) => row.team_id);

  if (!canApproveSop(ctx, sopTeamIds, grantRow?.role ?? null)) {
    return { error: "You don't have permission to publish changes directly. Submit this as a draft for review instead." };
  }

  if (sopRow?.require_review) {
    return {
      error:
        "This SOP requires review for every change. Submit this as a draft for review instead.",
    };
  }

  const result = await applySopUpdate(supabase, workspaceId, sopId, draft, user.id);
  if (result.error) return { error: result.error };

  return { id: sopId };
}
