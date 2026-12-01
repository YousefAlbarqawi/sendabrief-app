-- "Request access" for a SOP a member cannot open.
--
-- Reached from a link inside a SOP they *can* open: a team-scoped member
-- following a link to another team's procedure sees inert text, and this is
-- how they ask for it without leaving the app or knowing who to ask.
--
-- Approving a request writes a row in sop_grants, which is still the only
-- thing that grants access. This table is a queue, never a permission.

create table if not exists sop_access_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  sop_id uuid not null references sops(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id) on delete set null
);

-- One open request per person per SOP: asking twice is the same ask, and a
-- queue full of duplicates is a queue nobody works through.
create unique index if not exists sop_access_requests_open_idx
  on sop_access_requests (sop_id, user_id)
  where status = 'pending';

create index if not exists sop_access_requests_workspace_idx
  on sop_access_requests (workspace_id, status);

alter table sop_access_requests enable row level security;

-- Members can see their own requests. Everything else (listing a workspace's
-- queue, creating, resolving) goes through server actions on the admin client
-- after an explicit role check, same pattern as sop_grants.
create policy "Sop access requests: requester can view own"
  on sop_access_requests for select
  to authenticated
  using (user_id = auth.uid());
