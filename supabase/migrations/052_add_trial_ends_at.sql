-- Adds workspaces.trial_ends_at to support the 14-day Sendabrief Pro free trial.
--
-- Display-only, never an access-control column: Lemon Squeezy collects a card
-- upfront, so a trial grants full Pro access from the moment subscription_created
-- fires - workspaces.plan is already 'pro' for the whole trial, and every existing
-- gate (getPlanLimits() and the handful of direct plan !== 'pro' checks) keeps
-- working untouched. This column exists only so the billing page can render
-- "Free trial ends <date>" and so the webhook can pick the trial-start email over
-- the paid-confirmation email. Nothing may gate access on it.

alter table workspaces add column if not exists trial_ends_at timestamptz;
