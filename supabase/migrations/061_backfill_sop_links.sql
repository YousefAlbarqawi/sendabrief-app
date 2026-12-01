-- Backfill sop_links from the links already sitting in SOP content.
--
-- The index is rebuilt on every save (syncSopLinks), so it only covers SOPs
-- saved after 059 created the table. Any link authored before that, or during
-- a save whose index write failed, existed in the markup but nowhere else,
-- which silently disabled backlinks, delete warnings, team-assignment
-- warnings, and client-scope warnings for it.
--
-- Regex rather than a proper HTML parse because this runs in SQL: the value
-- being matched is a uuid in a fixed attribute the editor writes, and the
-- steps column is JSON, so the quote may be escaped. Anything it fails to
-- match is simply not backfilled and gets picked up on the next save.

insert into sop_links (workspace_id, source_sop_id, target_sop_id)
select distinct s.workspace_id, s.id, (m[1])::uuid
from sops s,
lateral regexp_matches(
  s.steps::text || coalesce(s.notes, ''),
  'data-sop-link=\\?"?([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})',
  'g'
) as m
where s.id <> (m[1])::uuid
  -- Cross-workspace ids can only come from hand-edited HTML; treated as noise.
  and exists (
    select 1 from sops t
    where t.id = (m[1])::uuid
      and t.workspace_id = s.workspace_id
  )
on conflict (source_sop_id, target_sop_id) do nothing;
