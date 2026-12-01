const { BASE_URL } = require("../constants");
const { toSteps, toRoles, toDefinitions } = require("./_parse");
const { SOP_OUTPUT_FIELDS } = require("../triggers/_hook-helpers");

// Only send fields the user actually filled in - matches the partial-update
// contract of PATCH /api/v1/sops/:id (omitted fields are left untouched).
const perform = (z, bundle) => {
  const body = {};
  if (bundle.inputData.title)       body.title       = bundle.inputData.title;
  if (bundle.inputData.trigger)     body.trigger     = bundle.inputData.trigger;
  if (bundle.inputData.steps)       body.steps       = toSteps(bundle.inputData.steps);
  if (bundle.inputData.roles)       body.roles       = toRoles(bundle.inputData.roles);
  if (bundle.inputData.notes)       body.notes       = bundle.inputData.notes;
  if (bundle.inputData.definitions) body.definitions = toDefinitions(bundle.inputData.definitions);

  return z
    .request({
      url: `${BASE_URL}/sops/${bundle.inputData.sop_id}`,
      method: "PATCH",
      body,
    })
    .then((response) => response.json.data);
};

module.exports = {
  key: "update_sop",
  noun: "SOP",
  display: {
    label: "Update SOP",
    description: "Updates an existing SOP's title, trigger, steps, roles, description, or glossary. Leave a field blank to keep it unchanged.",
  },
  operation: {
    inputFields: [
      {
        key: "sop_id",
        label: "SOP ID",
        type: "string",
        required: true,
        helpText: "Use the ID from a Find SOP search step, or from a New/Updated SOP trigger.",
      },
      { key: "title", label: "Title", type: "string" },
      { key: "trigger", label: "Trigger", type: "string" },
      { key: "steps", label: "Steps", type: "text", helpText: "One step per line. Replaces all existing steps." },
      { key: "roles", label: "Roles", type: "text", helpText: "One role per line. Replaces the existing role list." },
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
        helpText: "One per line, formatted as \"Term: Definition\". Replaces the existing glossary.",
      },
    ],
    perform,
    sample: {
      id: "5b1b6e2a-3f4c-4d8a-9c1e-2f3a4b5c6d7e",
      title: "Onboard a new client (updated)",
      trigger: "When a contract is signed",
      steps: [{ order: 1, text: "Send welcome email" }, { order: 2, text: "Schedule kickoff call" }],
      roles: ["Account Manager"],
      notes: null,
      definitions: [],
    },
    outputFields: SOP_OUTPUT_FIELDS,
  },
};
