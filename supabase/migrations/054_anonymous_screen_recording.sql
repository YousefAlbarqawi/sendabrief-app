-- Anonymous screen recording, so the Chrome extension works on /try without
-- an account.
--
-- The extension authenticates with a bearer token from `extension_tokens`,
-- which resolves to a user and a workspace. A visitor with no account has
-- neither, so both columns become nullable and a token is instead tied to a
-- hashed IP plus an expiry. `recording_sessions` gets the same treatment,
-- since a captured session has nowhere to live until the visitor signs up.

-- ── Tokens ─────────────────────────────────────────────────────────────────
alter table extension_tokens alter column user_id      drop not null;
alter table extension_tokens alter column workspace_id drop not null;

alter table extension_tokens
  add column if not exists anon_ip_hash text,
  -- Anonymous tokens are short-lived on purpose: they're minted per visit to
  -- /try and there's no account to revoke them from later.
  add column if not exists expires_at   timestamptz;

-- A token belongs to a user OR to an anonymous visitor, never neither.
alter table extension_tokens
  add constraint extension_tokens_owner_check
  check (user_id is not null or anon_ip_hash is not null);

create index if not exists extension_tokens_expires_at_idx
  on extension_tokens (expires_at) where user_id is null;

-- ── Sessions ───────────────────────────────────────────────────────────────
alter table recording_sessions alter column user_id      drop not null;
alter table recording_sessions alter column workspace_id drop not null;

alter table recording_sessions
  add column if not exists anon_token_id uuid references extension_tokens(id) on delete cascade,
  add column if not exists expires_at    timestamptz;

create index if not exists recording_sessions_anon_token_idx
  on recording_sessions (anon_token_id) where user_id is null;

-- The existing RLS policy is scoped `to authenticated` on user_id, so it
-- already excludes anonymous rows — they're reachable only via the
-- service-role client, keyed by the bearer token. No new policy needed, and
-- deliberately none added: an anonymous row must never be client-readable.

-- ── Cleanup helper ─────────────────────────────────────────────────────────
-- Anonymous captures are disposable. Called opportunistically from the app
-- rather than on a schedule (there's no cron in this project yet).
create or replace function purge_expired_anonymous_recordings()
returns void
language sql
security definer
set search_path = public
as $$
  delete from recording_sessions
   where user_id is null and expires_at is not null and expires_at < now();

  delete from extension_tokens
   where user_id is null and expires_at is not null and expires_at < now();
$$;

-- Same lesson as 053: revoking from anon/authenticated is not enough, because
-- EXECUTE on a new function is granted to PUBLIC by default and both roles
-- inherit it from there.
revoke execute on function purge_expired_anonymous_recordings() from public;
revoke execute on function purge_expired_anonymous_recordings() from anon, authenticated;
