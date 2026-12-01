"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";

export interface DeleteWebhookResult {
  error?: string;
  success?: boolean;
}

export async function deleteWebhook(id: string): Promise<DeleteWebhookResult> {
  if (!id) return { error: "Webhook ID is required." };

  const wsResult = await getWorkspace();
  if (wsResult.error || !wsResult.workspace) {
    return { error: wsResult.error ?? "Could not load workspace." };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };
  const ctx = await getMemberContext(wsResult.workspace.id, user.id);
  if (!ctx?.canUseApi) return { error: "You don't have permission to manage webhooks." };
  if (!getPlanLimits(wsResult.workspace.plan).webhooks) {
    return { error: "Webhooks are available on the Sendabrief Pro plan." };
  }

  const admin = getAdminClient();
  const { error } = await admin
    .from("webhooks")
    .delete()
    .eq("id", id)
    .eq("workspace_id", wsResult.workspace.id);

  if (error) return { error: "Failed to delete webhook." };
  return { success: true };
}
