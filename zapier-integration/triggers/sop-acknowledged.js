const { makeSubscribeHook, unsubscribeHook, performFromHook, makePerformList } = require("./_hook-helpers");

const SAMPLE = {
  sop_id: "5b1b6e2a-3f4c-4d8a-9c1e-2f3a4b5c6d7e",
  user_id: "d4e5f6a7-8b9c-4d1e-9f2a-3b4c5d6e7f8a",
  content_version: 3,
};

module.exports = {
  key: "sop_acknowledged",
  noun: "Acknowledgement",
  display: {
    label: "SOP Acknowledged (Mark as Read)",
    description: "Triggers when someone clicks \"Mark as read\" on a SOP, confirming they've reviewed the current version.",
  },
  operation: {
    type: "hook",
    performSubscribe: makeSubscribeHook("sop.acknowledged"),
    performUnsubscribe: unsubscribeHook,
    perform: performFromHook,
    performList: makePerformList(SAMPLE),
    sample: SAMPLE,
  },
};
