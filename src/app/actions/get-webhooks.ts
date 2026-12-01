"use server";

import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getMemberContext } from "@/lib/get-member-context";
import { getPlanLimits } from "@/lib/plan-gates";
import type { WebhookEvent } from "@/lib/webhook-events";

export interface WebhookRecord {
  id: string;
  name: string;
  url: string;
  events: WebhookEvent[];
  enabled: boolean;
  createdAt: string;
  lastTriggeredAt: string | null;
  /** Last 4 chars only - the full secret is only ever fetched on demand. */
  secretSuffix: string;
}

export interface GetWebhooksResult {
  error?: string;
  webhooks?: WebhookRecord[];
}

export async function getWebhooks(): Promise<GetWebhooksResult> {
  const wsResult = await getWorkspace();
  if (wsResult.error || !wsResult.workspace) {
    return { error: wsResult.error ?? "Could not load workspace." };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };
  const ctx = await getMemberContext(wsResult.workspace.id, user.id);
  if (!ctx?.canUseApi) return { error: "You don't have permission to view webhooks." };
  if (!getPlanLimits(wsResult.workspace.plan).webhooks) {
    return { error: "Webhooks are available on the Sendabrief Pro plan." };
  }

  const admin = getAdminClient();
  const { data, error } = await admin
    .from("webhooks")
    .select("id, name, url, events, enabled, created_at, last_triggered_at, secret")
    .eq("workspace_id", wsResult.workspace.id)
    .order("created_at", { ascending: false });

  if (error) return { error: "Failed to load webhooks." };

  const webhooks: WebhookRecord[] = (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    url: row.url,
    events: row.events as WebhookEvent[],
    enabled: row.enabled,
    createdAt: row.created_at,
    lastTriggeredAt: row.last_triggered_at,
    secretSuffix: row.secret.slice(-4),
  }));

  return { webhooks };
}
