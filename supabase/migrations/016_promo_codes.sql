-- Migration 016: promo_codes
-- Stores redeemable promo codes that grant free plan access for a set period.
-- Used for campaigns like Product Hunt ("PRODUCTHUNT" → 2 months free Team plan).

create table if not exists promo_codes (
  id          uuid        primary key default gen_random_uuid(),
  code        text        not null unique,          -- case-insensitive code, stored uppercase
  plan_tier   text        not null default 'team',  -- plan granted
  free_months int         not null default 2,       -- months of free access
  expires_at  timestamptz,                          -- NULL = never expires (code can always be redeemed)
  max_uses    int,                                  -- NULL = unlimited
  uses_count  int         not null default 0,
  created_at  timestamptz not null default now()
);

-- Tracks which workspace redeemed which code (one redemption per workspace per code)
create table if not exists promo_redemptions (
  id            uuid        primary key default gen_random_uuid(),
  promo_code_id uuid        not null references promo_codes(id),
  workspace_id  uuid        not null references workspaces(id) on delete cascade,
  redeemed_at   timestamptz not null default now(),
  unique (promo_code_id, workspace_id)
);

create index if not exists promo_redemptions_workspace_idx
  on promo_redemptions (workspace_id);

-- RLS: promo_codes are public-readable (needed to validate on the server via anon key),
-- but only service role can insert/update them.
alter table promo_codes enable row level security;
alter table promo_redemptions enable row level security;

create policy "Public can read promo codes"
  on promo_codes for select
  using (true);

create policy "Workspace owner can read own redemptions"
  on promo_redemptions for select
  using (
    workspace_id in (
      select id from workspaces where owner_id = auth.uid()
    )
  );

-- No seed — codes are created via the admin panel at /dashboard/admin/promo-codes.
