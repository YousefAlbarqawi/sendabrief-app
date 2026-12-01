-- ── Search-query analytics & step-level run/drop-off tracking ───────────────
-- Closes two confirmed gaps vs. competitors: Whale's zero-result/no-click
-- search split, and Tango's guide-level completion/drop-off tracking.
-- Sendabrief's library search is client-side (filters an already-loaded
-- array), so events are logged from the client when a debounced query
-- settles, rather than instrumenting a server search endpoint.

create table sop_search_events (
  id             uuid        default gen_random_uuid() primary key,
  workspace_id   uuid        not null references workspaces(id) on delete cascade,
  member_id      uuid        references auth.users(id) on delete set null,
  query          text        not null,
  result_count   integer     not null default 0,
  clicked_sop_id uuid        references sops(id) on delete set null,
  created_at     timestamptz not null default now()
);

create index idx_sop_search_events_workspace_id on sop_search_events(workspace_id);
create index idx_sop_search_events_created_at on sop_search_events(created_at);

alter table sop_search_events enable row level security;

create policy "workspace_members_can_read_search_events"
on sop_search_events for select
using (workspace_id = my_workspace_id());

create policy "authenticated_users_can_insert_search_events"
on sop_search_events for insert
with check (auth.uid() is not null);

create policy "authenticated_users_can_update_own_search_events"
on sop_search_events for update
using (member_id = auth.uid())
with check (member_id = auth.uid());

-- Run-mode ("Start") completion/drop-off, keyed on how many steps were
-- checked off before the reader finished or exited - the linear-walkthrough
-- analog to Tango's step-level completion graph.
create table sop_run_events (
  id              uuid        default gen_random_uuid() primary key,
  sop_id          uuid        not null references sops(id) on delete cascade,
  workspace_id    uuid        not null references workspaces(id) on delete cascade,
  member_id       uuid        references auth.users(id) on delete set null,
  total_steps     integer     not null,
  steps_completed integer     not null,
  completed       boolean     not null default false,
  created_at      timestamptz not null default now()
);

create index idx_sop_run_events_sop_id on sop_run_events(sop_id);
create index idx_sop_run_events_workspace_id on sop_run_events(workspace_id);

alter table sop_run_events enable row level security;

create policy "workspace_members_can_read_run_events"
on sop_run_events for select
using (workspace_id = my_workspace_id());

create policy "authenticated_users_can_insert_run_events"
on sop_run_events for insert
with check (auth.uid() is not null);
