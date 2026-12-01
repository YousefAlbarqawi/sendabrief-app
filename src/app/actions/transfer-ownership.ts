"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getAdminClient } from "@/lib/supabase/admin";
import { getMemberContext } from "@/lib/get-member-context";

export interface TransferOwnershipResult {
  success?: boolean;
  error?: string;
}

/** New owner must already be a Manager on the workspace. */
export async function transferOwnership(newOwnerUserId: string): Promise<TransferOwnershipResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Not authenticated." };

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);
  if (!workspaceId) return { error: "Could not determine workspace." };

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx || ctx.role !== "owner") {
    return { error: "Only the workspace owner can transfer ownership." };
  }
  if (newOwnerUserId === user.id) {
    return { error: "You're already the owner." };
  }

  const admin = getAdminClient();
  const { error } = await admin.rpc("transfer_workspace_ownership", {
    p_workspace_id: workspaceId,
    p_new_owner_user_id: newOwnerUserId,
  });

  if (error) {
    console.error("transfer_workspace_ownership error:", error);
    return { error: error.message.includes("must be an existing Manager")
      ? "The new owner must already be a Manager on this workspace."
      : "Failed to transfer ownership." };
  }

  return { success: true };
}
