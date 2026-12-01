-- ============================================================
-- Sendabrief — Initial Schema
-- ============================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ============================================================
-- Enums
-- ============================================================

create type plan_tier as enum ('free', 'starter', 'team', 'agency');
create type member_role as enum ('owner', 'member');
create type input_type as enum ('transcript', 'audio', 'chat');

-- ============================================================
-- Tables
-- ============================================================

create table workspaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  owner_id    uuid not null references auth.users(id) on delete cascade,
  plan        plan_tier not null default 'free',
  created_at  timestamptz not null default now()
);

create table workspace_members (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  user_id       uuid not null references auth.users(id) on delete cascade,
  role          member_role not null default 'member',
  joined_at     timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create table sops (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  title         text not null,
  trigger       text,
  steps         jsonb not null default '[]',
  roles         jsonb not null default '[]',
  notes         text,
  input_type    input_type not null default 'transcript',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table sop_versions (
  id              uuid primary key default gen_random_uuid(),
  sop_id          uuid not null references sops(id) on delete cascade,
  workspace_id    uuid not null references workspaces(id) on delete cascade,
  version_number  integer not null,
  title           text not null,
  trigger         text,
  steps           jsonb not null default '[]',
  roles           jsonb not null default '[]',
  notes           text,
  created_at      timestamptz not null default now(),
  created_by      uuid references auth.users(id) on delete set null,
  unique (sop_id, version_number)
);

create table invitations (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  email         text not null,
  token         uuid not null unique default gen_random_uuid(),
  expires_at    timestamptz not null default (now() + interval '7 days'),
  accepted_at   timestamptz
);

-- ============================================================
-- Indexes
-- ============================================================

create index on workspace_members (user_id);
create index on workspace_members (workspace_id);
create index on sops (workspace_id, updated_at desc);
create index on sop_versions (sop_id);
create index on invitations (token);
create index on invitations (email);

-- ============================================================
-- Auto-update updated_at on sops
-- ============================================================

create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger sops_updated_at
  before update on sops
  for each row execute function update_updated_at();

-- ============================================================
-- Workspace creation on user signup
-- Creates a workspace named after the user's email and adds
-- them as owner when a new row is inserted into auth.users.
-- ============================================================

create or replace function handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  new_workspace_id uuid;
begin
  insert into workspaces (name, owner_id)
  values (
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1), 'My Workspace'),
    new.id
  )
  returning id into new_workspace_id;

  insert into workspace_members (workspace_id, user_id, role)
  values (new_workspace_id, new.id, 'owner');

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ============================================================
-- Row-Level Security
-- ============================================================

alter table workspaces          enable row level security;
alter table workspace_members   enable row level security;
alter table sops                enable row level security;
alter table sop_versions        enable row level security;
alter table invitations         enable row level security;

-- Helper: returns the workspace_id the current user belongs to
-- (assumes one workspace per user for MVP)
create or replace function my_workspace_id()
returns uuid language sql stable security definer set search_path = public as $$
  select workspace_id
  from workspace_members
  where user_id = auth.uid()
  limit 1;
$$;

-- workspaces: members can read their own workspace; only owner can update
create policy "workspace members can view"
  on workspaces for select
  using (id = my_workspace_id());

create policy "workspace owner can update"
  on workspaces for update
  using (owner_id = auth.uid());

-- workspace_members: members can see their workspace roster
create policy "workspace members can view roster"
  on workspace_members for select
  using (workspace_id = my_workspace_id());

-- owner can insert/delete members (needed for invitations flow)
create policy "owner can manage members"
  on workspace_members for all
  using (
    workspace_id = my_workspace_id()
    and exists (
      select 1 from workspaces
      where id = workspace_id and owner_id = auth.uid()
    )
  );

-- sops: full CRUD within own workspace
create policy "workspace members can view sops"
  on sops for select
  using (workspace_id = my_workspace_id());

create policy "workspace members can insert sops"
  on sops for insert
  with check (workspace_id = my_workspace_id());

create policy "workspace members can update sops"
  on sops for update
  using (workspace_id = my_workspace_id());

create policy "workspace members can delete sops"
  on sops for delete
  using (workspace_id = my_workspace_id());

-- sop_versions: same workspace isolation
create policy "workspace members can view sop versions"
  on sop_versions for select
  using (workspace_id = my_workspace_id());

create policy "workspace members can insert sop versions"
  on sop_versions for insert
  with check (workspace_id = my_workspace_id());

-- invitations: owner can manage; invited email can read their own invite
create policy "owner can manage invitations"
  on invitations for all
  using (
    workspace_id = my_workspace_id()
    and exists (
      select 1 from workspaces
      where id = workspace_id and owner_id = auth.uid()
    )
  );

create policy "invited email can read invitation"
  on invitations for select
  using (email = (select email from auth.users where id = auth.uid()));
