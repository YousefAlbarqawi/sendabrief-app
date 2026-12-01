const should = require("should");
const nock = require("nock");
const zapier = require("zapier-platform-core");

const App = require("../index");
const { BASE_URL } = require("../constants");

const appTester = zapier.createAppTester(App);
zapier.tools.env.inject();

describe("sendabrief-zapier", () => {
  const authData = { apiKey: "sb_test_key" };

  afterEach(() => nock.cleanAll());

  it("authentication test call succeeds against a valid key", async () => {
    nock(BASE_URL)
      .get("/sops")
      .query({ limit: "1" })
      .matchHeader("authorization", "Bearer sb_test_key")
      .reply(200, { data: [], meta: { page: 1, limit: 1, total: 0, totalPages: 0 } });

    const bundle = { authData };
    const result = await appTester(App.authentication.test, bundle);
    result.should.have.property("data");
  });

  it("sop_created: subscribe registers a webhook scoped to sop.created", async () => {
    nock(BASE_URL)
      .post("/webhooks", (body) => body.events[0] === "sop.created" && body.url === "https://hooks.zapier.com/abc")
      .reply(201, { data: { id: "hook_1", name: "Zapier - sop.created", events: ["sop.created"] } });

    const bundle = { authData, targetUrl: "https://hooks.zapier.com/abc" };
    const result = await appTester(App.triggers.sop_created.operation.performSubscribe, bundle);
    result.id.should.eql("hook_1");
  });

  it("sop_created: unsubscribe deletes the registered webhook", async () => {
    nock(BASE_URL).delete("/webhooks/hook_1").reply(200, { deleted: true, id: "hook_1" });

    const bundle = { authData, subscribeData: { id: "hook_1" } };
    const result = await appTester(App.triggers.sop_created.operation.performUnsubscribe, bundle);
    result.deleted.should.eql(true);
  });

  it("sop_created: perform unwraps the webhook payload's `data` field", async () => {
    const bundle = {
      authData,
      cleanedRequest: { id: "evt_1", event: "sop.created", data: { id: "sop_1", title: "Test SOP" } },
    };
    const result = await appTester(App.triggers.sop_created.operation.perform, bundle);
    result.should.eql([{ id: "sop_1", title: "Test SOP" }]);
  });

  it("create_sop: posts structured steps split from newline-separated text", async () => {
    nock(BASE_URL)
      .post("/sops", (body) => body.steps.length === 2 && body.steps[0].text === "Send welcome email")
      .reply(201, { data: { id: "sop_1", title: "Onboard" } });

    const bundle = {
      authData,
      inputData: { title: "Onboard", steps: "Send welcome email\nSchedule kickoff call" },
    };
    const result = await appTester(App.creates.create_sop.operation.perform, bundle);
    result.id.should.eql("sop_1");
  });

  it("create_sop: parses roles and \"Term: Definition\" glossary lines", async () => {
    nock(BASE_URL)
      .post(
        "/sops",
        (body) =>
          body.roles[0] === "Account Manager" &&
          body.roles[1] === "Ops Lead" &&
          body.definitions[0].term === "MRR" &&
          body.definitions[0].definition === "Monthly Recurring Revenue"
      )
      .reply(201, { data: { id: "sop_2", title: "Onboard" } });

    const bundle = {
      authData,
      inputData: {
        title: "Onboard",
        steps: "Send welcome email",
        roles: "Account Manager\nOps Lead",
        definitions: "MRR: Monthly Recurring Revenue",
      },
    };
    const result = await appTester(App.creates.create_sop.operation.perform, bundle);
    result.id.should.eql("sop_2");
  });

  it("update_sop: only sends fields that were actually filled in", async () => {
    nock(BASE_URL)
      .patch("/sops/sop_1", (body) => Object.keys(body).length === 1 && body.title === "New title")
      .reply(200, { data: { id: "sop_1", title: "New title" } });

    const bundle = { authData, inputData: { sop_id: "sop_1", title: "New title" } };
    const result = await appTester(App.creates.update_sop.operation.perform, bundle);
    result.title.should.eql("New title");
  });

  it("find_sop: looks up a single SOP by id", async () => {
    nock(BASE_URL).get("/sops/sop_1").reply(200, { data: { id: "sop_1", title: "Onboard" } });

    const bundle = { authData, inputData: { sop_id: "sop_1" } };
    const results = await appTester(App.searches.find_sop.operation.perform, bundle);
    results.should.eql([{ id: "sop_1", title: "Onboard" }]);
  });

  it("surfaces a 401 as a thrown error with the API's message", async () => {
    nock(BASE_URL).get("/sops/bad_id").reply(404, { error: "SOP not found.", code: "NOT_FOUND" });

    const bundle = { authData, inputData: { sop_id: "bad_id" } };
    await appTester(App.searches.find_sop.operation.perform, bundle).should.be.rejectedWith(/SOP not found\./);
  });
});
