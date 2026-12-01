-- Email capture for the /try exit-intent + scroll-trigger popup.
--
-- Same lockdown shape as anonymous_sops/anonymous_usage (migration 053):
-- written only by the service-role client via capture-popup-lead.ts. RLS is
-- enabled and the anon/authenticated PostgREST grants are revoked outright,
-- because RLS alone does not stop the default Postgres grants from letting
-- the public anon key read or write this table directly.

create table popup_leads (
  id         uuid primary key default gen_random_uuid(),
  email      text not null,
  -- Which popup copy variant was shown, so conversion can be compared
  -- per-variant without a separate experiments table.
  variant    text not null,
  -- Which trigger fired it: "exit_intent" or "scroll".
  trigger    text not null,
  created_at timestamptz not null default now(),
  -- Salted hash, never a raw IP. Reused for the rate-limit bucket via
  -- claim_anonymous_generation(prefix), matching src/lib/anon-guard.ts.
  ip_hash    text
);

create index popup_leads_created_at_idx on popup_leads (created_at);

alter table popup_leads enable row level security;

revoke all on popup_leads from anon, authenticated;
