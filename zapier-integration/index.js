const zapier = require("zapier-platform-core");

const authentication = require("./authentication");

const sopCreated = require("./triggers/sop-created");
const sopUpdated = require("./triggers/sop-updated");
const sopDeleted = require("./triggers/sop-deleted");
const sopViewed = require("./triggers/sop-viewed");
const sopAcknowledged = require("./triggers/sop-acknowledged");

const createSop = require("./creates/create-sop");
const updateSop = require("./creates/update-sop");

const findSop = require("./searches/find-sop");

// Every outbound request gets the workspace's Sendabrief API key attached -
// this is the one place auth is wired in, so every trigger/search/create
// file above stays focused on its own endpoint instead of repeating this.
const includeApiKey = (request, z, bundle) => {
  if (bundle.authData && bundle.authData.apiKey) {
    request.headers = request.headers || {};
    request.headers.Authorization = `Bearer ${bundle.authData.apiKey}`;
  }
  return request;
};

// Sendabrief's API returns `{ error, code }` on failure - surface that as a
// real thrown error so it shows up clearly in the Zap's task history instead
// of a generic "unexpected response" from Zapier.
const handleErrors = (response, z, bundle) => {
  if (response.status >= 400) {
    const message =
      (response.json && response.json.error) || `Unexpected error (HTTP ${response.status}).`;
    throw new z.errors.Error(message, (response.json && response.json.code) || "REQUEST_ERROR", response.status);
  }
  return response;
};

module.exports = {
  version: require("./package.json").version,
  platformVersion: zapier.version,

  authentication,

  beforeRequest: [includeApiKey],
  afterResponse: [handleErrors],

  triggers: {
    [sopCreated.key]: sopCreated,
    [sopUpdated.key]: sopUpdated,
    [sopDeleted.key]: sopDeleted,
    [sopViewed.key]: sopViewed,
    [sopAcknowledged.key]: sopAcknowledged,
  },

  searches: {
    [findSop.key]: findSop,
  },

  creates: {
    [createSop.key]: createSop,
    [updateSop.key]: updateSop,
  },
};
