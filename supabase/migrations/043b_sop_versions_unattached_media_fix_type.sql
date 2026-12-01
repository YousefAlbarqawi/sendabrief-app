-- Reconstructed from production history (remote migration
-- 20260801163047_sop_versions_unattached_media_fix_type, applied directly
-- against the database rather than through a committed local file - a real
-- example of the migration bookkeeping drift this project has hit before).
-- No-op if run against a database that already has 043 applied as written
-- (both end at the same jsonb column), but keeps local history complete.

alter table sop_versions drop column if exists unattached_media;
alter table sop_versions add column unattached_media jsonb not null default '[]';
