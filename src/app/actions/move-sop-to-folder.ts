"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { canEditSop } from "@/lib/sop-permissions";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";

export interface MoveSopToFolderResult {
  success?: boolean;
  error?: string;
}

/** Files a SOP into a folder, or pass `folderId: null` to unfile it. */
export async function moveSopToFolder(
  sopId: string,
  folderId: string | null
): Promise<MoveSopToFolderResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx) return { error: "Could not determine workspace." };

  const admin = getAdminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").tagsAndFolders) {
    return { error: "Tags & folders are available on the Sendabrief Pro plan." };
  }

  const { data: sop } = await admin
    .from("sops")
    .select("id, workspace_id")
    .eq("id", sopId)
    .maybeSingle();
  if (!sop || sop.workspace_id !== workspaceId) return { error: "SOP not found." };

  const [{ data: sopTeams }, { data: grantRow }] = await Promise.all([
    admin.from("team_sops").select("team_id").eq("sop_id", sopId),
    admin.from("sop_grants").select("role").eq("sop_id", sopId).eq("user_id", user.id).maybeSingle(),
  ]);
  const sopTeamIds = (sopTeams ?? []).map((row) => row.team_id);
  if (!canEditSop(ctx, sopTeamIds, grantRow?.role ?? null)) {
    return { error: "You don't have permission to organize this SOP." };
  }

  if (folderId) {
    const { data: folder } = await admin
      .from("folders")
      .select("id, workspace_id")
      .eq("id", folderId)
      .maybeSingle();
    if (!folder || folder.workspace_id !== workspaceId) return { error: "Folder not found." };
  }

  const { error } = await admin.from("sops").update({ folder_id: folderId }).eq("id", sopId);
  if (error) return { error: "Failed to move SOP." };
  return { success: true };
}
