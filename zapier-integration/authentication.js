const { BASE_URL } = require("./constants");

// Zapier calls this after the user pastes in their key, to confirm it's
// valid before letting them build a Zap with it. Reuses the same
// GET /sops endpoint every other trigger/search hits, so a passing test
// call is a real guarantee the key + plan combination works end-to-end.
const test = (z, bundle) =>
  z
    .request({
      url: `${BASE_URL}/sops`,
      params: { limit: 1 },
    })
    .then((response) => response.json);

module.exports = {
  type: "custom",
  fields: [
    {
      key: "apiKey",
      label: "Sendabrief API Key",
      type: "password",
      required: true,
      helpText:
        "Find or create this at [Settings → API](https://sendabrief.com/dashboard/settings/api). Requires the Agency plan.",
    },
  ],
  test,
  // Static rather than templated from the key itself - avoids ever
  // rendering the credential value back to the user (flagged by Zapier's
  // integration checker, D003).
  connectionLabel: "Sendabrief",
};
