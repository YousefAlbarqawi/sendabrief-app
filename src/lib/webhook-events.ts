/** Central catalog of events a workspace webhook can subscribe to. */
export const WEBHOOK_EVENTS = [
  "sop.created",
  "sop.updated",
  "sop.deleted",
  "sop.viewed",
  "sop.acknowledged",
] as const;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export function isWebhookEvent(value: string): value is WebhookEvent {
  return (WEBHOOK_EVENTS as readonly string[]).includes(value);
}

export const WEBHOOK_EVENT_LABELS: Record<WebhookEvent, string> = {
  "sop.created":      "SOP created",
  "sop.updated":       "SOP updated",
  "sop.deleted":       "SOP deleted",
  "sop.viewed":        "SOP viewed",
  "sop.acknowledged":  "SOP acknowledged (Mark as read)",
};
