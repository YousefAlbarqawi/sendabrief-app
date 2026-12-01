"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";

export interface RenameFolderResult {
  success?: boolean;
  error?: string;
}

export async function renameFolder(folderId: string, name: string): Promise<RenameFolderResult> {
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

  const trimmed = name.trim();
  if (!trimmed) return { error: "Folder name can't be empty." };
  if (trimmed.length > 80) return { error: "Folder name is too long." };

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

  const { error } = await admin.from("folders").update({ name: trimmed }).eq("id", folderId);
  if (error) return { error: "Failed to rename folder." };
  return { success: true };
}
