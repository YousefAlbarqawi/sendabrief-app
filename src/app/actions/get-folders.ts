"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getAdminClient } from "@/lib/supabase/admin";
import { getPlanLimits } from "@/lib/plan-gates";
import type { Database } from "@/types/supabase";

export type FolderRow = Database["public"]["Tables"]["folders"]["Row"];

export interface GetFoldersResult {
  folders?: FolderRow[];
  error?: string;
}

/** Flat list of every folder in the workspace; callers build the tree from `parent_folder_id`. */
export async function getFolders(): Promise<GetFoldersResult> {
  const supabase = await createClient();
  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const admin = getAdminClient();

  const { data: workspaceRow } = await admin
    .from("workspaces")
    .select("plan")
    .eq("id", workspaceId)
    .single();
  if (!getPlanLimits(workspaceRow?.plan ?? "free").tagsAndFolders) {
    return { folders: [] };
  }

  const { data, error } = await admin
    .from("folders")
    .select("*")
    .eq("workspace_id", workspaceId)
    .order("name", { ascending: true });

  if (error) return { error: "Failed to load folders." };
  return { folders: data ?? [] };
}
