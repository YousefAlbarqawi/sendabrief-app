const { BASE_URL } = require("../constants");
const { SOP_OUTPUT_FIELDS } = require("../triggers/_hook-helpers");

const perform = (z, bundle) =>
  z
    .request({ url: `${BASE_URL}/sops/${bundle.inputData.sop_id}` })
    .then((response) => [response.json.data]);

module.exports = {
  key: "find_sop",
  noun: "SOP",
  display: {
    label: "Find SOP",
    description: "Looks up a single SOP by its ID - useful for feeding an ID into Update SOP.",
  },
  operation: {
    inputFields: [{ key: "sop_id", label: "SOP ID", type: "string", required: true }],
    perform,
    sample: {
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
    },
    outputFields: SOP_OUTPUT_FIELDS,
  },
};
