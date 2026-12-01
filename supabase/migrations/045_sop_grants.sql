create table if not exists sop_grants (
  id uuid primary key default gen_random_uuid(),
  sop_id uuid not null references sops(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role team_member_role not null default 'member',
  granted_by uuid references auth.users(id) on delete set null,
  added_at timestamptz not null default now(),
  unique (sop_id, user_id)
);

create index if not exists sop_grants_sop_id_idx on sop_grants(sop_id);
create index if not exists sop_grants_user_id_idx on sop_grants(user_id);

alter table sop_grants enable row level security;

-- Read-only for authenticated workspace members; writes are admin-client-only
-- via server actions gated on isOwnerOrAdmin (same "no direct-client write"
-- pattern as team_members.role updates).
create policy "Sop grants: workspace members can view"
  on sop_grants for select
  to authenticated
  using (
    exists (
      select 1 from sops s
      where s.id = sop_grants.sop_id
        and s.workspace_id = my_workspace_id()
    )
  );
