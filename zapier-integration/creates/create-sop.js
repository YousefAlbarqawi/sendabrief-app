const { BASE_URL } = require("../constants");
const { toSteps, toRoles, toDefinitions } = require("./_parse");
const { SOP_OUTPUT_FIELDS } = require("../triggers/_hook-helpers");

const perform = (z, bundle) => {
  const body = {
    title: bundle.inputData.title,
    trigger: bundle.inputData.trigger || null,
    steps: toSteps(bundle.inputData.steps),
    roles: toRoles(bundle.inputData.roles),
    notes: bundle.inputData.notes || null,
    definitions: toDefinitions(bundle.inputData.definitions),
  };

  return z
    .request({ url: `${BASE_URL}/sops`, method: "POST", body })
    .then((response) => response.json.data);
};

module.exports = {
  key: "create_sop",
  noun: "SOP",
  display: {
    label: "Create SOP",
    description: "Creates a new SOP in Sendabrief from structured text.",
  },
  operation: {
    inputFields: [
      { key: "title", label: "Title", type: "string", required: true },
      {
        key: "trigger",
        label: "Trigger",
        type: "string",
        helpText: "What kicks this process off? e.g. \"When a contract is signed\"",
      },
      {
        key: "steps",
        label: "Steps",
        type: "text",
        required: true,
        helpText: "One step per line.",
      },
      {
        key: "roles",
        label: "Roles",
        type: "text",
        helpText: "Who's responsible for this process, one role per line, e.g. \"Account Manager\". Shown as chips on the SOP and bolded automatically wherever they're mentioned in a step.",
      },
      {
        key: "notes",
        label: "Description",
        type: "text",
        helpText: "Shown as a short description under the title - not a separate \"Notes\" section.",
      },
      {
        key: "definitions",
        label: "Glossary terms",
        type: "text",
        helpText: "Optional. One per line, formatted as \"Term: Definition\" - these get highlighted automatically anywhere they appear in the SOP's steps or description.",
      },
    ],
    perform,
    sample: {
      id: "5b1b6e2a-3f4c-4d8a-9c1e-2f3a4b5c6d7e",
      title: "Onboard a new client",
      trigger: "When a contract is signed",
      steps: [{ order: 1, text: "Send welcome email" }],
      roles: ["Account Manager"],
      notes: null,
      definitions: [],
    },
    outputFields: SOP_OUTPUT_FIELDS,
  },
};
