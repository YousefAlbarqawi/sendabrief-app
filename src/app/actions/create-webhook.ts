"use server";

import { randomBytes } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { getAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/app/actions/get-workspace";
import { getMemberContext } from "@/lib/get-member-context";
import { MAX_WEBHOOKS } from "@/lib/api-constants";
import { WEBHOOK_EVENTS, type WebhookEvent } from "@/lib/webhook-events";
import { validateWebhookUrl } from "@/lib/validate-webhook-url";
import { getPlanLimits } from "@/lib/plan-gates";

export interface CreateWebhookResult {
  error?: string;
  id?: string;
  name?: string;
  url?: string;
  events?: WebhookEvent[];
  createdAt?: string;
  /** Full signing secret - shown once at creation time. */
  secret?: string;
}

export async function createWebhook(
  name: string,
  url: string,
  events: string[]
): Promise<CreateWebhookResult> {
  const trimmedName = name.trim();
  if (!trimmedName) return { error: "Webhook name is required." };
  if (trimmedName.length > 80) return { error: "Name must be 80 characters or fewer." };

  const validEvents = events.filter((e): e is WebhookEvent =>
    (WEBHOOK_EVENTS as readonly string[]).includes(e)
  );
  if (validEvents.length === 0) return { error: "Select at least one event to subscribe to." };

  const urlCheck = await validateWebhookUrl(url);
  if (!urlCheck.ok) return { error: urlCheck.error };

  // ── Gate: Pro only ────────────────────────────────────────────────────
  const wsResult = await getWorkspace();
  if (wsResult.error || !wsResult.workspace) {
    return { error: wsResult.error ?? "Could not load workspace." };
  }
  const workspace = wsResult.workspace;
  if (!getPlanLimits(workspace.plan).webhooks) {
    return { error: "Webhooks are available on the Sendabrief Pro plan." };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };
  const ctx = await getMemberContext(workspace.id, user.id);
  if (!ctx?.canUseApi) return { error: "You don't have permission to manage webhooks." };

  const admin = getAdminClient();
  const { count, error: countErr } = await admin
    .from("webhooks")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspace.id);

  if (countErr) return { error: "Failed to validate webhook count." };
  if ((count ?? 0) >= MAX_WEBHOOKS) {
    return { error: `You've reached the limit of ${MAX_WEBHOOKS} webhooks. Delete one before creating another.` };
  }

  const secret = "whsec_" + randomBytes(24).toString("hex");

  const { data, error } = await admin
    .from("webhooks")
    .insert({
      workspace_id: workspace.id,
      name: trimmedName,
      url,
      secret,
      events: validEvents,
    })
    .select("id, name, url, events, created_at")
    .single();

  if (error || !data) return { error: "Failed to create webhook. Please try again." };

  return {
    id: data.id,
    name: data.name,
    url: data.url,
    events: data.events as WebhookEvent[],
    createdAt: data.created_at,
    secret,
  };
}
