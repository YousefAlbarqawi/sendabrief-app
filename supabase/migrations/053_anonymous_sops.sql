-- Anonymous (no-signup) SOP generation, for the public /try lead magnet.
--
-- A visitor generates a SOP without an account, sees the full result, and is
-- then asked to sign up to save it. The generated draft parks here until they
-- either claim it (on signup) or it expires.
--
-- Both tables are written ONLY by the service-role client. RLS is enabled and
-- the anon/authenticated grants are revoked, following the lesson from
-- migration 050: RLS alone is not enough, because the default Postgres grants
-- still let anyone holding the public anon key read and write via PostgREST.
-- Here that would mean reading other visitors' drafts and, worse, forging
-- rate-limit rows to get unlimited free AI generations.

-- ── Parked anonymous drafts ────────────────────────────────────────────────
create table anonymous_sops (
  id             uuid primary key default gen_random_uuid(),
  -- The full SopDraft, same shape the authed generator produces. Stored whole
  -- rather than normalised into `sops` because it has no workspace to belong
  -- to yet, and most of these are never claimed.
  draft          jsonb not null,
  input_type     text not null,
  created_at     timestamptz not null default now(),
  -- Unclaimed drafts are disposable. 30 days is long enough to survive a
  -- "I'll come back to this tomorrow" and short enough that this table
  -- doesn't grow without bound.
  expires_at     timestamptz not null default (now() + interval '30 days'),
  claimed_at     timestamptz,
  claimed_by     uuid references auth.users(id) on delete set null,
  claimed_sop_id uuid references sops(id) on delete set null,
  -- Salted hash, never a raw IP. Used only to attribute abuse after the fact;
  -- the live rate-limit counter lives in anonymous_usage.
  ip_hash        text
);

create index anonymous_sops_expires_at_idx on anonymous_sops (expires_at)
  where claimed_at is null;

-- ── Per-IP daily quota ─────────────────────────────────────────────────────
-- Deliberately in Postgres rather than an in-memory Map: this endpoint calls
-- a paid model with no account behind it, and an in-process counter resets on
-- every cold start and isn't shared between serverless instances, so it would
-- not actually hold. (Same weakness already noted for the REST API limiter in
-- src/lib/api-auth.ts.)
create table anonymous_usage (
  ip_hash     text not null,
  day         date not null default current_date,
  generations integer not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (ip_hash, day)
);

-- Atomic check-and-increment. Doing this in one statement (rather than a
-- read, then a write from the app) is what makes the quota hold under
-- concurrent requests from the same IP — the obvious way to attack a naive
-- limiter is to fire N requests at once and race the read.
--
-- Returns the generation count AFTER this call. The caller compares it to the
-- limit: over the limit means the request is rejected, and the increment is
-- still recorded so hammering the endpoint doesn't reset anything.
create or replace function claim_anonymous_generation(p_ip_hash text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  insert into anonymous_usage (ip_hash, day, generations, updated_at)
  values (p_ip_hash, current_date, 1, now())
  on conflict (ip_hash, day) do update
    set generations = anonymous_usage.generations + 1,
        updated_at  = now()
  returning generations into v_count;

  return v_count;
end;
$$;

-- ── Lockdown ───────────────────────────────────────────────────────────────
alter table anonymous_sops  enable row level security;
alter table anonymous_usage enable row level security;

revoke all on anonymous_sops, anonymous_usage from anon, authenticated;

-- NOTE: revoking from anon/authenticated is NOT sufficient for a function.
-- Postgres grants EXECUTE on new functions to PUBLIC by default and both
-- roles inherit it from there, which left this callable at
-- /rest/v1/rpc/claim_anonymous_generation with any anon key — i.e. arbitrary
-- writes into anonymous_usage. PUBLIC has to be revoked explicitly.
revoke execute on function claim_anonymous_generation(text) from public;
revoke execute on function claim_anonymous_generation(text) from anon, authenticated;
