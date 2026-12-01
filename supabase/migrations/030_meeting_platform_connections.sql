-- Real OAuth integration with meeting platforms (Zoom, Google Meet via
-- Drive, Microsoft Teams via Graph/OneDrive), replacing the manual
-- paste-transcript/upload-recording-only flow from
-- MEETING_PLATFORM_INTEGRATION_INPUT_OVERVIEW.md with an actual account
-- connection per user. Tokens are per-user (each person's own Zoom/Google/
-- Microsoft account), not per-workspace - recordings live in the
-- individual's cloud library, not the workspace's.

create type meeting_platform as enum ('zoom', 'google', 'microsoft');

create table if not exists meeting_platform_connections (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references auth.users(id) on delete cascade,
  provider              meeting_platform not null,
  access_token          text not null,
  refresh_token         text,
  expires_at            timestamptz,
  provider_account_email text,
  scope                 text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (user_id, provider)
);

create index if not exists meeting_platform_connections_user_idx
  on meeting_platform_connections (user_id);

-- RLS: scoped to the connecting user. All reads/writes go through Server
-- Actions and Route Handlers using the request-scoped (cookie) client, never
-- the browser directly - tokens are never selected into client component
-- props, mirroring how client_access_tokens.sql scopes by ownership rather
-- than disabling RLS outright.
alter table meeting_platform_connections enable row level security;

create policy "Users manage their own platform connections"
  on meeting_platform_connections
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
