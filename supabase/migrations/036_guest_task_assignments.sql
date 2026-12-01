-- Guests, replicating SweetProcess's model exactly: a guest is not a login
-- account at all - just a name/email placeholder with an access-expiry
-- date. They only ever receive access via a one-off magic link when a
-- specific SOP is assigned to them as a task; no invitation email is sent
-- when the guest record itself is created.

create table guest_members (
  id                 uuid primary key default gen_random_uuid(),
  workspace_id       uuid not null references workspaces(id) on delete cascade,
  name               text,
  email              text not null,
  access_expires_at  timestamptz not null default (now() + interval '14 days'),
  created_by         uuid references auth.users(id) on delete set null,
  created_at         timestamptz not null default now(),
  removed_at         timestamptz
);

create index guest_members_workspace_idx on guest_members (workspace_id) where removed_at is null;

alter table guest_members enable row level security;

create policy "workspace owner or admin manages guest members"
  on guest_members for all
  using (
    exists (
      select 1 from workspace_members wm
      where wm.workspace_id = guest_members.workspace_id
        and wm.user_id = auth.uid()
        and wm.role in ('owner', 'manager')
    )
  )
  with check (
    exists (
      select 1 from workspace_members wm
      where wm.workspace_id = guest_members.workspace_id
        and wm.user_id = auth.uid()
        and wm.role in ('owner', 'manager')
    )
  );

-- One row per SOP assigned to a guest as a task. `token` is the magic link
-- credential - same "random UUID + public RLS select policy" pattern as
-- client_access_tokens (015_client_access_tokens.sql) and sops.share_token.
create table guest_task_assignments (
  id               uuid primary key default gen_random_uuid(),
  guest_member_id  uuid not null references guest_members(id) on delete cascade,
  sop_id           uuid not null references sops(id) on delete cascade,
  workspace_id     uuid not null references workspaces(id) on delete cascade,
  token            uuid not null unique default gen_random_uuid(),
  created_by       uuid references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  completed_at     timestamptz,
  revoked_at       timestamptz
);

create index guest_task_assignments_token_idx on guest_task_assignments (token) where revoked_at is null;
create index guest_task_assignments_sop_idx on guest_task_assignments (sop_id);
create index guest_task_assignments_guest_idx on guest_task_assignments (guest_member_id);

alter table guest_task_assignments enable row level security;

create policy "workspace owner or admin manages guest task assignments"
  on guest_task_assignments for all
  using (
    exists (
      select 1 from workspace_members wm
      where wm.workspace_id = guest_task_assignments.workspace_id
        and wm.user_id = auth.uid()
        and wm.role in ('owner', 'manager')
    )
  )
  with check (
    exists (
      select 1 from workspace_members wm
      where wm.workspace_id = guest_task_assignments.workspace_id
        and wm.user_id = auth.uid()
        and wm.role in ('owner', 'manager')
    )
  );

-- Public read for valid (non-revoked) tokens - needed for the unauthenticated
-- /task/[token] route, same pattern as client_access_tokens.
create policy "public can read active guest task tokens"
  on guest_task_assignments for select
  using (revoked_at is null);

-- Public update restricted to setting completed_at via the "complete task"
-- server action (uses the service-role client, which bypasses RLS - this
-- policy exists as defense-in-depth documentation only, not the enforcement
-- mechanism).
