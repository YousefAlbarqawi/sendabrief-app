-- ============================================================
-- Post-signup onboarding state + lifecycle email bookkeeping.
--
-- Onboarding state lives on `workspaces` rather than in its own table for
-- one reason: the flow only ever runs for the workspace owner (Free is
-- capped at 1 member, and invited members are deliberately excluded from
-- it), so a per-user table would carry a user_id that is always the owner.
-- This also sits next to the pre-existing `onboarding_skipped` boolean from
-- migration 004, which is reused here rather than duplicated.
--
-- Reality always overrides these columns: a workspace with at least one SOP
-- is treated as onboarded whatever the flags say, so a stale row can never
-- push someone back through a flow they have already outgrown.
-- ============================================================

alter table workspaces
  -- Which function of the business the owner said they run. Drives the
  -- suggested processes, the SOP generation context (department), and the
  -- post-onboarding suggestions. Free text rather than an enum so adding a
  -- role later is a code change, not a migration.
  ADD COLUMN IF NOT EXISTS onboarding_role text,
  -- The process they chose to write first. Kept so the resume card and the
  -- stall email can both name it back to them instead of asking again.
  ADD COLUMN IF NOT EXISTS onboarding_process text,
  ADD COLUMN IF NOT EXISTS onboarding_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS onboarding_completed_at timestamptz,
  -- Dismissals are separate from completion: someone can finish the flow and
  -- still want the checklist gone, or bounce off the resume card without
  -- abandoning onboarding entirely.
  ADD COLUMN IF NOT EXISTS resume_dismissed_at timestamptz,
  ADD COLUMN IF NOT EXISTS checklist_dismissed_at timestamptz;

-- ============================================================
-- Lifecycle emails
--
-- The delayed onboarding emails are driven by a daily Vercel cron, and a
-- cron that fires twice must not email twice. The unique constraint is the
-- idempotency guarantee: the send path inserts first and only sends when the
-- insert wins, so a duplicate run conflicts instead of delivering.
-- ============================================================

create table if not exists lifecycle_emails (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null references auth.users(id) on delete cascade,
  -- e.g. 'onboarding_stall', 'first_sop_live', 'second_sop'.
  email_key text not null,
  sent_at  timestamptz not null default now(),
  unique (user_id, email_key)
);

create index if not exists lifecycle_emails_user_idx on lifecycle_emails(user_id);

-- Written only by the cron route through the service-role client. RLS is
-- enabled AND the default PostgREST grants are revoked, because enabling RLS
-- alone leaves the anon/authenticated roles' table grants in place - the
-- exact gap migration 050 had to close for api_keys and webhooks.
alter table lifecycle_emails enable row level security;
revoke all on lifecycle_emails from anon, authenticated;
