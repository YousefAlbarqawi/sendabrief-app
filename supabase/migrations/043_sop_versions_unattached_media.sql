-- ── Version history was silently dropping unattached/detached images ───────
-- sop_versions never captured `unattached_media`, so every version snapshot
-- (on edit, on approve, on restore) lost track of images extracted from a
-- source document that weren't yet attached to a step. Diffing and preview
-- couldn't show what changed there because the data was never recorded.
-- jsonb (not text[]) to match sops.unattached_media and every other array
-- column on this table (steps/roles/definitions are all jsonb too).

alter table sop_versions add column if not exists unattached_media jsonb not null default '[]';
