-- Outbound webhooks (Agency plan) — Public API & Third-Party Integrations
-- Lets a workspace register a URL to receive POSTed events (sop.created,
-- sop.updated, sop.deleted, sop.viewed, sop.acknowledged) for its own
-- automation (Zapier "Catch Hook", n8n, internal services, etc).

CREATE TABLE IF NOT EXISTS webhooks (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id       UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name               TEXT NOT NULL,
  url                TEXT NOT NULL,
  secret             TEXT NOT NULL,           -- plaintext: needed at delivery time to sign the payload
  events             TEXT[] NOT NULL DEFAULT '{}',
  enabled            BOOLEAN NOT NULL DEFAULT true,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_triggered_at  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS webhooks_workspace_id_idx ON webhooks (workspace_id);

-- RLS: same pattern as api_keys (migration 014) — all access goes through
-- server actions using the admin/service-role client, never exposed to the browser.
ALTER TABLE webhooks DISABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id   UUID NOT NULL REFERENCES webhooks(id) ON DELETE CASCADE,
  event        TEXT NOT NULL,
  success      BOOLEAN NOT NULL,
  status_code  INT,
  error        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS webhook_deliveries_webhook_id_idx ON webhook_deliveries (webhook_id, created_at DESC);

ALTER TABLE webhook_deliveries DISABLE ROW LEVEL SECURITY;
