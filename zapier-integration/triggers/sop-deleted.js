const { makeSubscribeHook, unsubscribeHook, performFromHook, makePerformList } = require("./_hook-helpers");

const SAMPLE = { id: "5b1b6e2a-3f4c-4d8a-9c1e-2f3a4b5c6d7e" };

module.exports = {
  key: "sop_deleted",
  noun: "SOP",
  display: {
    label: "SOP Deleted",
    description: "Triggers when a SOP is deleted from Sendabrief.",
  },
  operation: {
    type: "hook",
    performSubscribe: makeSubscribeHook("sop.deleted"),
    performUnsubscribe: unsubscribeHook,
    perform: performFromHook,
    performList: makePerformList(SAMPLE),
    sample: SAMPLE,
  },
};
