-- Task 25: Public API Access (Agency)
-- Creates api_keys table for storing hashed API keys per workspace.

CREATE TABLE IF NOT EXISTS api_keys (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id   UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  key_hash       TEXT NOT NULL UNIQUE,
  key_prefix     TEXT NOT NULL,           -- first 12 chars of raw key, shown in UI
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at   TIMESTAMPTZ,
  revoked_at     TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS api_keys_workspace_id_idx ON api_keys (workspace_id);
CREATE INDEX IF NOT EXISTS api_keys_key_hash_idx     ON api_keys (key_hash);

-- RLS: owners manage their workspace's keys via server-side service-role client only.
-- No direct client RLS needed — all key operations go through server actions using
-- the admin client.  Keep RLS disabled; the service-role key is never exposed.
ALTER TABLE api_keys DISABLE ROW LEVEL SECURITY;
