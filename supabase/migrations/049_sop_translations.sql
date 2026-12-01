-- SOP Translation feature: whole-SOP snapshot translations with a mandatory
-- human-review gate before publish. One row per (sop_id, locale).
-- Mirrors sop_drafts' "no authenticated-write RLS policy, mutate only via
-- admin client in server actions" idiom (see migration 035).

CREATE TYPE sop_translation_status AS ENUM ('pending_review', 'published', 'stale');

CREATE TABLE sop_translations (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sop_id                  uuid NOT NULL REFERENCES sops(id) ON DELETE CASCADE,
  workspace_id            uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  locale                  text NOT NULL,           -- validated against an app-level allowlist, not a DB enum
  title                   text NOT NULL,
  trigger                 text,
  steps                   jsonb NOT NULL DEFAULT '[]',
  roles                   jsonb NOT NULL DEFAULT '[]',
  notes                   text,
  definitions             jsonb NOT NULL DEFAULT '[]',
  status                  sop_translation_status NOT NULL DEFAULT 'pending_review',
  source_content_version  integer NOT NULL,        -- sops.content_version this was generated from
  translated_by           uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_by             uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at             timestamptz,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sop_id, locale)
);

CREATE INDEX sop_translations_sop_id_idx ON sop_translations (sop_id);
CREATE INDEX sop_translations_workspace_id_idx ON sop_translations (workspace_id);

CREATE TRIGGER sop_translations_updated_at
  BEFORE UPDATE ON sop_translations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE sop_translations ENABLE ROW LEVEL SECURITY;

-- Workspace members can read every translation (any status) for their
-- workspace. Finer-grained team/grant visibility is enforced in the server
-- action, same as sop_drafts' own SELECT policy.
CREATE POLICY "workspace members can view sop translations"
  ON sop_translations FOR SELECT
  USING (workspace_id = my_workspace_id());

-- Public (anon) read: only published translations, only for SOPs that are
-- themselves publicly shared. Mirrors 008_share_token.sql's condition shape.
CREATE POLICY "public can view published translations for shared sops"
  ON sop_translations FOR SELECT
  USING (
    status = 'published'
    AND EXISTS (
      SELECT 1 FROM sops s
      WHERE s.id = sop_translations.sop_id
        AND s.share_token IS NOT NULL
    )
  );

-- No INSERT/UPDATE/DELETE policy: every mutation (create, approve, delete,
-- stale-flip) goes through server actions using the service-role/admin
-- client after canEditSop/canApproveSop + plan-gate checks — same idiom as
-- sop_drafts' status transitions.

-- ── Staleness trigger ────────────────────────────────────────────────────
-- Whenever a SOP's content_version actually changes (already computed by
-- the existing BEFORE UPDATE trigger `increment_sop_content_version` from
-- 012_sop_acknowledgements.sql — this AFTER trigger observes that
-- post-increment value in the same statement), flip every non-stale
-- translation for that SOP to 'stale'. A DB trigger is used (not app code
-- in applySopUpdate) so it fires correctly regardless of which code path
-- bumps content_version, matching the existing trigger-based idiom for
-- content_version itself.
CREATE OR REPLACE FUNCTION mark_sop_translations_stale()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE sop_translations
     SET status = 'stale'
   WHERE sop_id = NEW.id
     AND status IN ('published', 'pending_review');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER sop_translations_stale_trigger
AFTER UPDATE ON sops
FOR EACH ROW
WHEN (NEW.content_version IS DISTINCT FROM OLD.content_version)
EXECUTE FUNCTION mark_sop_translations_stale();
