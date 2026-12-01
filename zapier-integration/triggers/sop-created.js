const { makeSubscribeHook, unsubscribeHook, performFromHook, makePerformList, SOP_OUTPUT_FIELDS } = require("./_hook-helpers");

const SAMPLE = {
  id: "5b1b6e2a-3f4c-4d8a-9c1e-2f3a4b5c6d7e",
  title: "Onboard a new client",
  trigger: "When a contract is signed",
  steps: [{ order: 1, text: "Send welcome email" }],
  roles: ["Account Manager"],
  notes: null,
  definitions: [],
  input_type: "transcript",
  created_at: "2026-01-01T12:00:00.000Z",
  updated_at: "2026-01-01T12:00:00.000Z",
};

module.exports = {
  key: "sop_created",
  noun: "SOP",
  display: {
    label: "New SOP Created",
    description: "Triggers when a new SOP is created in Sendabrief.",
  },
  operation: {
    type: "hook",
    performSubscribe: makeSubscribeHook("sop.created"),
    performUnsubscribe: unsubscribeHook,
    perform: performFromHook,
    performList: makePerformList(SAMPLE),
    sample: SAMPLE,
    outputFields: SOP_OUTPUT_FIELDS,
  },
};
