-- ── Tags & Folders ───────────────────────────────────────────────────────
-- Closes the "no folders, categories, or tags — flat library" gap: a
-- many-to-many tag layer (cross-cutting labels) plus a self-referencing
-- folder tree (containment), mirroring the two-axis model every researched
-- competitor (Guru, Whale, Document360) converges on independently.

create table tags (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name         text not null,
  created_at   timestamptz not null default now(),
  created_by   uuid references auth.users(id) on delete set null,
  unique (workspace_id, name)
);

create table sop_tags (
  id       uuid primary key default gen_random_uuid(),
  sop_id   uuid not null references sops(id) on delete cascade,
  tag_id   uuid not null references tags(id) on delete cascade,
  added_at timestamptz not null default now(),
  unique (sop_id, tag_id)
);

create table folders (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null references workspaces(id) on delete cascade,
  name             text not null,
  parent_folder_id uuid references folders(id) on delete cascade,
  created_at       timestamptz not null default now(),
  created_by       uuid references auth.users(id) on delete set null
);

alter table sops add column if not exists folder_id uuid references folders(id) on delete set null;

create index tags_workspace_id_idx on tags(workspace_id);
create index sop_tags_sop_id_idx on sop_tags(sop_id);
create index sop_tags_tag_id_idx on sop_tags(tag_id);
create index folders_workspace_id_idx on folders(workspace_id);
create index folders_parent_folder_id_idx on folders(parent_folder_id);
create index sops_folder_id_idx on sops(folder_id);

-- ── RLS ──────────────────────────────────────────────────────────────────
-- Defense-in-depth only; Server Actions do the real workspace_id + role
-- filtering via the admin client (see get-member-context.ts), same pattern
-- as teams (024_procedure_teams.sql).

alter table tags enable row level security;
alter table sop_tags enable row level security;
alter table folders enable row level security;

create policy "Tags: workspace members can view"
  on tags for select to authenticated
  using (workspace_id = my_workspace_id());

create policy "Tags: workspace members can insert"
  on tags for insert to authenticated
  with check (workspace_id = my_workspace_id());

create policy "Tags: workspace members can update"
  on tags for update to authenticated
  using (workspace_id = my_workspace_id());

create policy "Tags: workspace members can delete"
  on tags for delete to authenticated
  using (workspace_id = my_workspace_id());

create policy "Sop tags: workspace members can view"
  on sop_tags for select to authenticated
  using (exists (select 1 from sops s where s.id = sop_tags.sop_id and s.workspace_id = my_workspace_id()));

create policy "Sop tags: workspace members can insert"
  on sop_tags for insert to authenticated
  with check (exists (select 1 from sops s where s.id = sop_tags.sop_id and s.workspace_id = my_workspace_id()));

create policy "Sop tags: workspace members can delete"
  on sop_tags for delete to authenticated
  using (exists (select 1 from sops s where s.id = sop_tags.sop_id and s.workspace_id = my_workspace_id()));

create policy "Folders: workspace members can view"
  on folders for select to authenticated
  using (workspace_id = my_workspace_id());

create policy "Folders: workspace members can insert"
  on folders for insert to authenticated
  with check (workspace_id = my_workspace_id());

create policy "Folders: workspace members can update"
  on folders for update to authenticated
  using (workspace_id = my_workspace_id());

create policy "Folders: workspace members can delete"
  on folders for delete to authenticated
  using (workspace_id = my_workspace_id());
