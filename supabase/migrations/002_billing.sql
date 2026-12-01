-- 002_billing.sql
-- Adds Paddle billing columns to workspaces table.

alter table workspaces
  add column if not exists paddle_customer_id     text,
  add column if not exists paddle_subscription_id text,
  add column if not exists plan_expires_at         timestamptz;
