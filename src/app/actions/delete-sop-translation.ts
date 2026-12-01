"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { canApproveSop } from "@/lib/sop-permissions";
import type { SopGrantRole } from "@/types/supabase";

export interface DeleteSopTranslationResult {
  success?: boolean;
  error?: string;
}

/**
 * Removes a translation row — used both to reject a pending AI draft and to
 * unpublish/remove a previously-published translation. There's no separate
 * "rejected" status: re-running translateSop regenerates a fresh draft on
 * demand, so there's no audit-trail need for keeping a rejected snapshot
 * around the way sop_drafts does.
 */
export async function deleteSopTranslation(translationId: string): Promise<DeleteSopTranslationResult> {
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

  const { data: translation, error: fetchError } = await supabase
    .from("sop_translations")
    .select("sop_id")
    .eq("id", translationId)
    .eq("workspace_id", workspaceId)
    .single();

  if (fetchError || !translation) return { error: "Translation not found." };

  const [{ data: sopTeams }, { data: grantRow }] = await Promise.all([
    supabase.from("team_sops").select("team_id").eq("sop_id", translation.sop_id),
    supabase.from("sop_grants").select("role").eq("sop_id", translation.sop_id).eq("user_id", user.id).maybeSingle(),
  ]);
  const sopTeamIds = (sopTeams ?? []).map((row) => row.team_id);
  const grantRole = (grantRow?.role ?? null) as SopGrantRole | null;

  if (!canApproveSop(ctx, sopTeamIds, grantRole)) {
    return { error: "You don't have permission to remove this translation." };
  }

  const { error: deleteError } = await getAdminClient()
    .from("sop_translations")
    .delete()
    .eq("id", translationId);

  if (deleteError) return { error: "Failed to remove translation." };

  return { success: true };
}
