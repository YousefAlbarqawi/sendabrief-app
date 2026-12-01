-- Collapses the 4-tier pricing model (free/starter/team/agency) down to 2
-- (free/pro). No live paying customers exist at the time of this migration,
-- so any row currently on a paid tier is treated as moving to Pro rather
-- than being silently downgraded to Free.
--
-- Postgres enums can't drop values in place, so this recreates the type:
-- add a temp column of the new type, backfill it, swap it in, then drop
-- and rename the enum. `workspaces.plan` is the only column using
-- `plan_tier` (confirmed by grepping every prior migration) - the
-- `promo_codes.plan_tier` column is a plain `text` column, unrelated to
-- this enum type, and doesn't need migrating.

create type plan_tier_new as enum ('free', 'pro');

alter table workspaces add column plan_new plan_tier_new;

update workspaces
set plan_new = case
  when plan = 'free' then 'free'::plan_tier_new
  else 'pro'::plan_tier_new
end;

alter table workspaces alter column plan_new set not null;
alter table workspaces alter column plan_new set default 'free';

alter table workspaces drop column plan;
alter table workspaces rename column plan_new to plan;

drop type plan_tier;
alter type plan_tier_new rename to plan_tier;
