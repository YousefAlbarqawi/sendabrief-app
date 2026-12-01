"use server";

import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspaceId } from "@/lib/get-active-workspace-id";
import { getMemberContext } from "@/lib/get-member-context";
import { dispatchWebhookEvent } from "@/lib/webhooks";

export interface DeleteSopResult {
  error?: string;
}

export async function deleteSop(id: string): Promise<DeleteSopResult> {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "You must be signed in to delete a SOP." };
  }

  const workspaceId = await getActiveWorkspaceId(supabase, user.id);

  if (!workspaceId) {
    return { error: "Could not determine your workspace." };
  }

  const ctx = await getMemberContext(workspaceId, user.id);
  if (!ctx) {
    return { error: "Could not determine your workspace." };
  }

  if (!ctx.isOwnerOrAdmin) {
    return { error: "Only the workspace owner or an account-wide Manager can delete a SOP." };
  }

  const { error: deleteError } = await supabase
    .from("sops")
    .delete()
    .eq("id", id)
    .eq("workspace_id", workspaceId as string);

  if (deleteError) {
    return { error: "Failed to delete SOP. Please try again." };
  }

  void dispatchWebhookEvent(workspaceId, "sop.deleted", { id });

  return {};
}
