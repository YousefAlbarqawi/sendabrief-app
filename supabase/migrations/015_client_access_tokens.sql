-- Task 29: Client workspace sharing (Agency plan)
-- Creates client_access_tokens table for read-only workspace share links

create table if not exists client_access_tokens (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  label        text not null default 'Client link',
  token        uuid not null unique default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  revoked_at   timestamptz
);

-- Index for fast token lookups on the public route
create index if not exists client_access_tokens_token_idx
  on client_access_tokens (token)
  where revoked_at is null;

-- Index for listing tokens by workspace
create index if not exists client_access_tokens_workspace_idx
  on client_access_tokens (workspace_id);

-- RLS
alter table client_access_tokens enable row level security;

-- Workspace owners can manage their tokens
create policy "Workspace owner manages client tokens"
  on client_access_tokens
  for all
  using (
    workspace_id in (
      select id from workspaces where owner_id = auth.uid()
    )
  )
  with check (
    workspace_id in (
      select id from workspaces where owner_id = auth.uid()
    )
  );

-- Public read for valid (non-revoked) tokens — needed for the unauthenticated route
-- This policy allows the server action (using anon key) to look up tokens
create policy "Public can read active client tokens"
  on client_access_tokens
  for select
  using (revoked_at is null);
