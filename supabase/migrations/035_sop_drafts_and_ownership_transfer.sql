-- Draft/approval workflow for SOP edits: a Manager approves drafts
-- submitted by Members and Editors. Today SOP edits are live-instant (see
-- update-sop-with-version.ts); this table lets an edit be held for review
-- instead of writing straight to `sops`.

create type sop_draft_status as enum ('pending', 'approved', 'rejected');

create table sop_drafts (
  id                uuid primary key default gen_random_uuid(),
  sop_id            uuid not null references sops(id) on delete cascade,
  workspace_id      uuid not null references workspaces(id) on delete cascade,
  title             text not null,
  trigger           text,
  steps             jsonb not null default '[]',
  roles             jsonb not null default '[]',
  notes             text,
  definitions       jsonb not null default '[]',
  input_type        input_type not null,
  unattached_media  jsonb not null default '[]',
  status            sop_draft_status not null default 'pending',
  submitted_by      uuid references auth.users(id) on delete set null,
  submitted_at      timestamptz not null default now(),
  reviewed_by       uuid references auth.users(id) on delete set null,
  reviewed_at       timestamptz,
  review_note       text
);

create index sop_drafts_sop_status_idx on sop_drafts (sop_id, status);
create index sop_drafts_workspace_status_idx on sop_drafts (workspace_id, status);

alter table sop_drafts enable row level security;

-- Workspace members can view drafts in their workspace (server actions do
-- the finer-grained team-visibility + approve-permission filtering).
create policy "workspace members can view sop drafts"
  on sop_drafts for select
  using (workspace_id = my_workspace_id());

create policy "workspace members can insert sop drafts"
  on sop_drafts for insert
  with check (workspace_id = my_workspace_id());

-- No direct-client update policy: approve/reject only happens through
-- server actions using the service-role client, which enforce
-- canApproveSop() before writing.

-- Ownership transfer: atomic swap of workspaces.owner_id + both members'
-- roles. New owner must already be a Manager.
create or replace function transfer_workspace_ownership(p_workspace_id uuid, p_new_owner_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_current_owner_id uuid;
begin
  select owner_id into v_current_owner_id from workspaces where id = p_workspace_id for update;
  if v_current_owner_id is null then
    raise exception 'Workspace not found';
  end if;

  if not exists (
    select 1 from workspace_members
    where workspace_id = p_workspace_id and user_id = p_new_owner_user_id and role = 'manager'
  ) then
    raise exception 'New owner must be an existing Manager on this workspace';
  end if;

  update workspaces set owner_id = p_new_owner_user_id where id = p_workspace_id;
  update workspace_members set role = 'manager' where workspace_id = p_workspace_id and user_id = v_current_owner_id;
  update workspace_members set role = 'owner' where workspace_id = p_workspace_id and user_id = p_new_owner_user_id;
end;
$$;
