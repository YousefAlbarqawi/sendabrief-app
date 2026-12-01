-- Task 22 extension: Mark as Read + Stale Detection
-- Adds content_version to sops and a separate acknowledgements table.

-- ── 1. content_version column on sops ─────────────────────────────────────
ALTER TABLE sops ADD COLUMN IF NOT EXISTS content_version integer NOT NULL DEFAULT 1;

-- ── 2. Trigger: auto-increment content_version on meaningful edits ─────────
-- Fires BEFORE UPDATE; bumps version only when actual content fields change,
-- not when share_token, updated_at, etc. are touched.
CREATE OR REPLACE FUNCTION increment_sop_content_version()
RETURNS TRIGGER AS $$
BEGIN
  IF (
    NEW.title    IS DISTINCT FROM OLD.title    OR
    NEW.trigger  IS DISTINCT FROM OLD.trigger  OR
    NEW.steps    IS DISTINCT FROM OLD.steps    OR
    NEW.roles    IS DISTINCT FROM OLD.roles    OR
    NEW.notes    IS DISTINCT FROM OLD.notes
  ) THEN
    NEW.content_version = OLD.content_version + 1;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER sop_content_version_trigger
BEFORE UPDATE ON sops
FOR EACH ROW EXECUTE FUNCTION increment_sop_content_version();

-- ── 3. sop_acknowledgements table ─────────────────────────────────────────
-- One row per (sop_id, user_id) — upserted on "Mark as read".
-- content_version records which version was acknowledged so we can detect stale reads.
CREATE TABLE sop_acknowledgements (
  id                uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  sop_id            uuid        NOT NULL REFERENCES sops(id) ON DELETE CASCADE,
  workspace_id      uuid        NOT NULL,
  user_id           uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  acknowledged_at   timestamptz DEFAULT now() NOT NULL,
  content_version   integer     NOT NULL DEFAULT 1,
  UNIQUE (sop_id, user_id)
);

CREATE INDEX idx_sop_acks_sop_id      ON sop_acknowledgements(sop_id);
CREATE INDEX idx_sop_acks_workspace_id ON sop_acknowledgements(workspace_id);
CREATE INDEX idx_sop_acks_user_id     ON sop_acknowledgements(user_id);

ALTER TABLE sop_acknowledgements ENABLE ROW LEVEL SECURITY;

-- Workspace members can read acknowledgements for their workspace
CREATE POLICY "workspace_members_can_read_acks"
ON sop_acknowledgements FOR SELECT
USING (workspace_id = my_workspace_id());

-- Authenticated users can upsert their own acknowledgement
CREATE POLICY "users_can_upsert_own_ack"
ON sop_acknowledgements FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "users_can_update_own_ack"
ON sop_acknowledgements FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);
