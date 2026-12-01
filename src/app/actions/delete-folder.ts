"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";

export interface DeleteFolderResult {
  success?: boolean;
  error?: string;
}

/** Deletes a folder and its subfolders (cascade); SOPs inside are unfiled, not deleted. */
export async function deleteFolder(folderId: string): Promise<DeleteFolderResult> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or an admin can manage folders." };
  }

  const admin = getAdminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").tagsAndFolders) {
    return { error: "Tags & folders are available on the Sendabrief Pro plan." };
  }

  const { data: folder } = await admin
    .from("folders")
    .select("id, workspace_id")
    .eq("id", folderId)
    .maybeSingle();
  if (!folder || folder.workspace_id !== workspaceId) return { error: "Folder not found." };

  const { error } = await admin.from("folders").delete().eq("id", folderId);
  if (error) return { error: "Failed to delete folder." };
  return { success: true };
}
