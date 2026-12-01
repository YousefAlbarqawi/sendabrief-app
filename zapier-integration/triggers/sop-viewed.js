const { makeSubscribeHook, unsubscribeHook, performFromHook, makePerformList } = require("./_hook-helpers");

// This and sop-acknowledged are the triggers that make Sendabrief's Zapier
// integration more than basic CRUD - they expose the read-confirmation /
// staleness signal (sop_views, sop_acknowledgements) as first-class Zap
// triggers, the same way Guru's "Card Viewed" trigger ties into its
// verification system rather than just card create/update/delete.
const SAMPLE = {
  sop_id: "5b1b6e2a-3f4c-4d8a-9c1e-2f3a4b5c6d7e",
  viewer_id: "d4e5f6a7-8b9c-4d1e-9f2a-3b4c5d6e7f8a",
};

module.exports = {
  key: "sop_viewed",
  noun: "View",
  display: {
    label: "SOP Viewed",
    description: "Triggers when someone views a SOP (throttled to one per viewer per 30 minutes).",
  },
  operation: {
    type: "hook",
    performSubscribe: makeSubscribeHook("sop.viewed"),
    performUnsubscribe: unsubscribeHook,
    perform: performFromHook,
    performList: makePerformList(SAMPLE),
    sample: SAMPLE,
  },
};
