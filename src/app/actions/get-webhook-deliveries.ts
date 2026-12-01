"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";

export interface WebhookDeliveryRecord {
  id: string;
  event: string;
  success: boolean;
  statusCode: number | null;
  error: string | null;
  createdAt: string;
}

export interface GetWebhookDeliveriesResult {
  error?: string;
  deliveries?: WebhookDeliveryRecord[];
}

const RECENT_LIMIT = 20;

export async function getWebhookDeliveries(webhookId: string): Promise<GetWebhookDeliveriesResult> {
  if (!webhookId) return { error: "Webhook ID is required." };

  const wsResult = await getWorkspace();
  if (wsResult.error || !wsResult.workspace) {
    return { error: wsResult.error ?? "Could not load workspace." };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };
  const ctx = await getMemberContext(wsResult.workspace.id, user.id);
  if (!ctx?.canUseApi) return { error: "You don't have permission to view webhook deliveries." };
  if (!getPlanLimits(wsResult.workspace.plan).webhooks) {
    return { error: "Webhooks are available on the Sendabrief Pro plan." };
  }

  const admin = getAdminClient();

  // Workspace-scope guard: confirm the webhook belongs to this workspace before returning its deliveries.
  const { data: hook } = await admin
    .from("webhooks")
    .select("id")
    .eq("id", webhookId)
    .eq("workspace_id", wsResult.workspace.id)
    .single();

  if (!hook) return { error: "Webhook not found." };

  const { data, error } = await admin
    .from("webhook_deliveries")
    .select("id, event, success, status_code, error, created_at")
    .eq("webhook_id", webhookId)
    .order("created_at", { ascending: false })
    .limit(RECENT_LIMIT);

  if (error) return { error: "Failed to load delivery history." };

  const deliveries: WebhookDeliveryRecord[] = (data ?? []).map((row) => ({
    id: row.id,
    event: row.event,
    success: row.success,
    statusCode: row.status_code,
    error: row.error,
    createdAt: row.created_at,
  }));

  return { deliveries };
}
