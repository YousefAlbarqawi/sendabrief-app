create table if not exists client_access_token_sops (
  id uuid primary key default gen_random_uuid(),
  client_access_token_id uuid not null references client_access_tokens(id) on delete cascade,
  sop_id uuid not null references sops(id) on delete cascade,
  added_at timestamptz not null default now(),
  unique (client_access_token_id, sop_id)
);

create index if not exists client_access_token_sops_token_idx
  on client_access_token_sops (client_access_token_id);
create index if not exists client_access_token_sops_sop_idx
  on client_access_token_sops (sop_id);

alter table client_access_token_sops enable row level security;

-- Defense-in-depth only: server actions write via the admin client after
-- explicit workspace/ownership checks, same pattern as team_sops.
create policy "Workspace owner manages token sop scoping"
  on client_access_token_sops for all
  using (
    exists (
      select 1
      from client_access_tokens t
      join workspaces w on w.id = t.workspace_id
      where t.id = client_access_token_sops.client_access_token_id
        and w.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from client_access_tokens t
      join workspaces w on w.id = t.workspace_id
      where t.id = client_access_token_sops.client_access_token_id
        and w.owner_id = auth.uid()
    )
  );

-- Public can read scoping rows for active tokens (needed by the anon-validated
-- public portal route, mirroring client_access_tokens' own public-read policy).
create policy "Public can read scoping for active tokens"
  on client_access_token_sops for select
  using (
    exists (
      select 1 from client_access_tokens t
      where t.id = client_access_token_sops.client_access_token_id
        and t.revoked_at is null
    )
  );
