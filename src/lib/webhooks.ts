/**
 * Outbound webhook signing & delivery.
 *
 * dispatchWebhookEvent() is the fire-and-forget entry point called from SOP
 * lifecycle actions/routes - it must never throw or block its caller (same
 * contract as trackSopView). deliverWebhook() does the actual signed POST +
 * delivery log and is also used directly by the "send test event" action,
 * where the caller awaits the result to show it in the UI.
 */

import { createHmac, randomUUID } from "crypto";
import { getAdminClient } from "@/lib/supabase/admin";
import type { WebhookEvent } from "@/lib/webhook-events";

const DELIVERY_TIMEOUT_MS = 8_000;

export interface WebhookTarget {
  id: string;
  url: string;
  secret: string;
}

export interface DeliveryResult {
  success: boolean;
  statusCode: number | null;
  error: string | null;
}

/** Looks up enabled webhooks subscribed to `event` and delivers to each. Swallows all errors. */
export async function dispatchWebhookEvent(
  workspaceId: string,
  event: WebhookEvent,
  data: Record<string, unknown>
): Promise<void> {
  try {
    const admin = getAdminClient();
    const { data: hooks } = await admin
      .from("webhooks")
      .select("id, url, secret")
      .eq("workspace_id", workspaceId)
      .eq("enabled", true)
      .contains("events", [event]);

    if (!hooks || hooks.length === 0) return;

    await Promise.all(hooks.map((hook) => deliverWebhook(hook, event, data)));
  } catch {
    // Webhook dispatch must never break the calling operation.
  }
}

/** Signs and POSTs a single event to one webhook, retries once, and logs the outcome. */
export async function deliverWebhook(
  hook: WebhookTarget,
  event: string,
  data: Record<string, unknown>
): Promise<DeliveryResult> {
  const admin = getAdminClient();
  const body = JSON.stringify({
    id: randomUUID(),
    event,
    created_at: new Date().toISOString(),
    data,
  });
  const signature = createHmac("sha256", hook.secret).update(body).digest("hex");

  const attempt = async (): Promise<DeliveryResult> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DELIVERY_TIMEOUT_MS);
    try {
      const res = await fetch(hook.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Sendabrief-Event": event,
          "X-Sendabrief-Signature": `sha256=${signature}`,
        },
        body,
        signal: controller.signal,
      });
      return {
        success: res.ok,
        statusCode: res.status,
        error: res.ok ? null : `Endpoint responded with HTTP ${res.status}.`,
      };
    } catch (err) {
      return {
        success: false,
        statusCode: null,
        error: err instanceof Error ? err.message : "Request failed.",
      };
    } finally {
      clearTimeout(timeout);
    }
  };

  let result = await attempt();
  if (!result.success) result = await attempt(); // one retry on failure/timeout

  await Promise.all([
    admin.from("webhook_deliveries").insert({
      webhook_id: hook.id,
      event,
      success: result.success,
      status_code: result.statusCode,
      error: result.error,
    }),
    admin
      .from("webhooks")
      .update({ last_triggered_at: new Date().toISOString() })
      .eq("id", hook.id),
  ]);

  return result;
}
