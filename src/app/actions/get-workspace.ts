"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthedUser } from "@/lib/require-auth";
import type { Database } from "@/types/supabase";

export type WorkspaceRow = Database["public"]["Tables"]["workspaces"]["Row"];

export interface GetWorkspaceResult {
  workspace?: WorkspaceRow;
  error?: string;
}

export async function getWorkspace(): Promise<GetWorkspaceResult> {
  const supabase = await createClient();

  const user = await getAuthedUser();
  if (!user) return { error: "Not authenticated." };

  const { data: workspaceId, error: rpcError } = await supabase.rpc("my_workspace_id");
  if (rpcError || !workspaceId) return { error: "Could not determine workspace." };

  const { data, error: fetchError } = await supabase
    .from("workspaces")
    .select("*")
    .eq("id", workspaceId as string)
    .single();

  if (fetchError || !data) return { error: "Failed to load workspace." };

  return { workspace: data };
}
