const { BASE_URL } = require("../constants");

/**
 * Shared REST Hook subscribe/unsubscribe/perform logic for every SOP event
 * trigger. Each trigger file just supplies its own event name and sample -
 * the subscribe call registers a webhook scoped to that single event via
 * POST /api/v1/webhooks, and unsubscribe deletes it via DELETE /api/v1/webhooks/:id.
 */

function makeSubscribeHook(eventName) {
  return (z, bundle) =>
    z
      .request({
        url: `${BASE_URL}/webhooks`,
        method: "POST",
        body: {
          name: `Zapier - ${eventName}`,
          url: bundle.targetUrl,
          events: [eventName],
        },
      })
      .then((response) => response.json.data);
}

const unsubscribeHook = (z, bundle) =>
  z
    .request({
      url: `${BASE_URL}/webhooks/${bundle.subscribeData.id}`,
      method: "DELETE",
    })
    .then((response) => response.json);

// Sendabrief's webhook body is `{ id, event, created_at, data }` - Zapier
// only cares about the inner `data` (or `data` merged with an id if missing).
const performFromHook = (z, bundle) => {
  const payload = bundle.cleanedRequest;
  const record = payload && typeof payload === "object" ? payload.data ?? payload : payload;
  return [record];
};

// Used for the "Test trigger" step in the Zap editor before a real event has
// ever fired. Each event has a different payload shape (a full SOP vs. a
// view/acknowledgement record), so this returns the trigger's own `sample`
// rather than hitting a live endpoint whose shape wouldn't match.
function makePerformList(sample) {
  return () => [sample];
}

// Zapier auto-labels output fields from raw JSON keys unless told otherwise -
// "notes" would show up as "Notes" when a user maps this into a later step,
// but in the actual app it's an unlabeled description line under the title,
// not a separate "Notes" section. Every full-SOP-shaped trigger/search
// shares this so the label is consistent everywhere it appears in Zapier's UI.
const SOP_OUTPUT_FIELDS = [
  { key: "id", label: "SOP ID" },
  { key: "title", label: "Title" },
  { key: "trigger", label: "Trigger" },
  { key: "steps", label: "Steps" },
  { key: "roles", label: "Roles" },
  { key: "notes", label: "Description" },
  { key: "definitions", label: "Glossary Terms" },
  { key: "input_type", label: "Input Type" },
  { key: "created_at", label: "Created At", type: "datetime" },
  { key: "updated_at", label: "Updated At", type: "datetime" },
];

module.exports = { makeSubscribeHook, unsubscribeHook, performFromHook, makePerformList, SOP_OUTPUT_FIELDS };
