"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getMemberContext } from "@/lib/get-member-context";
import { WEBHOOK_EVENTS, type WebhookEvent } from "@/lib/webhook-events";
import { validateWebhookUrl } from "@/lib/validate-webhook-url";
import { getPlanLimits } from "@/lib/plan-gates";

export interface UpdateWebhookInput {
  id: string;
  name?: string;
  url?: string;
  events?: string[];
  enabled?: boolean;
}

export interface UpdateWebhookResult {
  error?: string;
  success?: boolean;
}

export async function updateWebhook(input: UpdateWebhookInput): Promise<UpdateWebhookResult> {
  if (!input.id) return { error: "Webhook ID is required." };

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

  const update: { name?: string; url?: string; events?: WebhookEvent[]; enabled?: boolean } = {};

  if (input.name !== undefined) {
    const trimmed = input.name.trim();
    if (!trimmed) return { error: "Webhook name is required." };
    if (trimmed.length > 80) return { error: "Name must be 80 characters or fewer." };
    update.name = trimmed;
  }

  if (input.url !== undefined) {
    const urlCheck = await validateWebhookUrl(input.url);
    if (!urlCheck.ok) return { error: urlCheck.error };
    update.url = input.url;
  }

  if (input.events !== undefined) {
    const validEvents = input.events.filter((e): e is WebhookEvent =>
      (WEBHOOK_EVENTS as readonly string[]).includes(e)
    );
    if (validEvents.length === 0) return { error: "Select at least one event to subscribe to." };
    update.events = validEvents;
  }

  if (input.enabled !== undefined) update.enabled = input.enabled;

  if (Object.keys(update).length === 0) {
    return { error: "Nothing to update." };
  }

  const admin = getAdminClient();
  const { error } = await admin
    .from("webhooks")
    .update(update)
    .eq("id", input.id)
    .eq("workspace_id", wsResult.workspace.id);

  if (error) return { error: "Failed to update webhook." };
  return { success: true };
}
