"use server";

import { createClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";

export interface UpdateWorkspaceResult {
  success?: boolean;
  name?: string;
  error?: string;
}

function adminClient() {
  return createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function updateWorkspace(patch: { name: string }): Promise<UpdateWorkspaceResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx?.isOwnerOrAdmin) return { error: "Only the workspace owner or an admin can rename the workspace." };

  const trimmed = patch.name.trim();
  if (!trimmed) return { error: "Workspace name is required." };
  if (trimmed.length > 80) return { error: "Workspace name must be 80 characters or fewer." };

  const admin = adminClient();
  const { error } = await admin.from("workspaces").update({ name: trimmed }).eq("id", workspaceId);
  if (error) return { error: "Failed to update workspace." };

  return { success: true, name: trimmed };
}
