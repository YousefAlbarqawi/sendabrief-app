"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";

export interface CreateFolderResult {
  id?: string;
  error?: string;
}

const MAX_FOLDER_DEPTH = 3; // root + 2 nested levels — proportionate to Sendabrief's flat library today

/** Depth of `folderId` within its tree, root = 0. */
async function folderDepth(
  admin: ReturnType<typeof getAdminClient>,
  folderId: string
): Promise<number> {
  let depth = 0;
  let currentId: string | null = folderId;
  while (currentId) {
    const result: { data: { parent_folder_id: string | null } | null } = await admin
      .from("folders")
      .select("parent_folder_id")
      .eq("id", currentId)
      .maybeSingle();
    const data = result.data;
    if (!data?.parent_folder_id) break;
    currentId = data.parent_folder_id;
    depth += 1;
  }
  return depth;
}

export async function createFolder(
  name: string,
  parentFolderId: string | null
): Promise<CreateFolderResult> {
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
    return { error: "Folders are available on the Sendabrief Pro plan." };
  }

  if (parentFolderId) {
    const { data: parent } = await admin
      .from("folders")
      .select("id, workspace_id")
      .eq("id", parentFolderId)
      .maybeSingle();
    if (!parent || parent.workspace_id !== workspaceId) {
      return { error: "Parent folder not found." };
    }
    const parentDepth = await folderDepth(admin, parentFolderId);
    if (parentDepth + 1 >= MAX_FOLDER_DEPTH) {
      return { error: `Folders can only be nested ${MAX_FOLDER_DEPTH} levels deep.` };
    }
  }

  const { data, error } = await admin
    .from("folders")
    .insert({
      workspace_id: workspaceId,
      name: trimmed,
      parent_folder_id: parentFolderId,
      created_by: user.id,
    })
    .select("id")
    .single();

  if (error) return { error: "Failed to create folder." };
  return { id: data.id };
}
