-- SOP-to-SOP links ("branching"): one row per link from a source SOP's
-- rich text to another SOP in the same workspace.
--
-- Derived index, not the source of truth: the anchor markup inside
-- sops.steps / sops.notes is authoritative, and this table is rebuilt from
-- it on every save (see src/lib/sop-links.ts, syncSopLinks). It exists so
-- backlinks ("what links to this SOP?"), delete warnings, and link
-- resolution are single queries instead of scanning every SOP's HTML.

create table if not exists sop_links (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  source_sop_id uuid not null references sops(id) on delete cascade,
  target_sop_id uuid not null references sops(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (source_sop_id, target_sop_id),
  -- A SOP linking to itself is always an editing mistake, never a branch.
  constraint sop_links_no_self_link check (source_sop_id <> target_sop_id)
);

create index if not exists sop_links_source_idx on sop_links(source_sop_id);
create index if not exists sop_links_target_idx on sop_links(target_sop_id);
create index if not exists sop_links_workspace_idx on sop_links(workspace_id);

alter table sop_links enable row level security;

-- Read-only for workspace members; every write goes through the admin client
-- inside applySopUpdate/applySopCreate after the caller's edit rights have
-- already been checked (same "no direct-client write" pattern as team_sops).
create policy "Sop links: workspace members can view"
  on sop_links for select
  to authenticated
  using (workspace_id = my_workspace_id());
