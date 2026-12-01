-- ── Procedure Teams ──────────────────────────────────────────────────────
-- Mirrors SweetProcess's Teams concept: a named group that controls which
-- SOPs ("procedures") a set of workspace members can see. Scoped to
-- procedures only for v1 — no Processes/Policies/Folders yet.

create table teams (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  name         text not null,
  description  text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  created_by   uuid references auth.users(id) on delete set null
);

create table team_members (
  id       uuid primary key default gen_random_uuid(),
  team_id  uuid not null references teams(id) on delete cascade,
  user_id  uuid not null references auth.users(id) on delete cascade,
  added_at timestamptz not null default now(),
  unique (team_id, user_id)
);

create table team_sops (
  id       uuid primary key default gen_random_uuid(),
  team_id  uuid not null references teams(id) on delete cascade,
  sop_id   uuid not null references sops(id) on delete cascade,
  added_at timestamptz not null default now(),
  unique (team_id, sop_id)
);

create index teams_workspace_id_idx on teams(workspace_id);
create index team_members_team_id_idx on team_members(team_id);
create index team_members_user_id_idx on team_members(user_id);
create index team_sops_team_id_idx on team_sops(team_id);
create index team_sops_sop_id_idx on team_sops(sop_id);

create trigger teams_updated_at
  before update on teams
  for each row execute function update_updated_at();

-- ── RLS ──────────────────────────────────────────────────────────────────
-- NOTE: my_workspace_id() only resolves the user's first-joined workspace,
-- not necessarily their currently-active one after a workspace switch (see
-- get-members.ts / getActiveWorkspaceId for the existing workaround). These
-- policies exist as defense-in-depth against direct client access; Server
-- Actions do explicit workspace_id filtering via the admin client and the
-- resolved active workspace id, same pattern as get-members.ts.

alter table teams enable row level security;
alter table team_members enable row level security;
alter table team_sops enable row level security;

create policy "Teams: workspace members can view"
  on teams for select to authenticated
  using (workspace_id = my_workspace_id());

create policy "Teams: workspace members can insert"
  on teams for insert to authenticated
  with check (workspace_id = my_workspace_id());

create policy "Teams: workspace members can update"
  on teams for update to authenticated
  using (workspace_id = my_workspace_id());

create policy "Teams: workspace members can delete"
  on teams for delete to authenticated
  using (workspace_id = my_workspace_id());

create policy "Team members: workspace members can view"
  on team_members for select to authenticated
  using (exists (
    select 1 from teams t where t.id = team_members.team_id and t.workspace_id = my_workspace_id()
  ));

create policy "Team members: workspace members can insert"
  on team_members for insert to authenticated
  with check (exists (
    select 1 from teams t where t.id = team_members.team_id and t.workspace_id = my_workspace_id()
  ));

create policy "Team members: workspace members can delete"
  on team_members for delete to authenticated
  using (exists (
    select 1 from teams t where t.id = team_members.team_id and t.workspace_id = my_workspace_id()
  ));

create policy "Team sops: workspace members can view"
  on team_sops for select to authenticated
  using (exists (
    select 1 from teams t where t.id = team_sops.team_id and t.workspace_id = my_workspace_id()
  ));

create policy "Team sops: workspace members can insert"
  on team_sops for insert to authenticated
  with check (exists (
    select 1 from teams t where t.id = team_sops.team_id and t.workspace_id = my_workspace_id()
  ));

create policy "Team sops: workspace members can delete"
  on team_sops for delete to authenticated
  using (exists (
    select 1 from teams t where t.id = team_sops.team_id and t.workspace_id = my_workspace_id()
  ));
