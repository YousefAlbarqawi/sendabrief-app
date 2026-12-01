"use server";

import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";

export interface CreateWorkspaceResult {
  success?: boolean;
  error?: string;
}

export async function createWorkspace(): Promise<CreateWorkspaceResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  // Verify the user truly has no workspace before creating one
  const { data: existingId } = await supabase.rpc("my_workspace_id");
  if (existingId) return { error: "You already belong to a workspace." };

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const name =
    user.user_metadata?.full_name ??
    (user.email ? user.email.split("@")[0] : "My Workspace");

  const { data: workspace, error: createError } = await admin
    .from("workspaces")
    .insert({ name: `${name}'s Workspace`, owner_id: user.id })
    .select("id")
    .single();

  if (createError || !workspace) return { error: "Failed to create workspace." };

  const { error: memberError } = await admin
    .from("workspace_members")
    .insert({ workspace_id: workspace.id, user_id: user.id, role: "owner" });

  if (memberError) return { error: "Workspace created but membership failed. Please contact support." };

  return { success: true };
}
