"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getMemberContext } from "@/lib/get-member-context";
import { deliverWebhook } from "@/lib/webhooks";
import { getPlanLimits } from "@/lib/plan-gates";

export interface TestWebhookResult {
  error?: string;
  success?: boolean;
  statusCode?: number | null;
}

/** Sends a synthetic `webhook.test` event to one webhook and awaits the result. */
export async function testWebhook(id: string): Promise<TestWebhookResult> {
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
  const { data: hook, error } = await admin
    .from("webhooks")
    .select("id, url, secret, enabled")
    .eq("id", id)
    .eq("workspace_id", wsResult.workspace.id)
    .single();

  if (error || !hook) return { error: "Webhook not found." };
  if (!hook.enabled) return { error: "This webhook is disabled. Enable it before sending a test." };

  const result = await deliverWebhook(hook, "webhook.test", {
    message: "This is a test event from Sendabrief.",
  });

  if (!result.success) {
    return { error: result.error ?? "Delivery failed.", statusCode: result.statusCode };
  }
  return { success: true, statusCode: result.statusCode };
}
