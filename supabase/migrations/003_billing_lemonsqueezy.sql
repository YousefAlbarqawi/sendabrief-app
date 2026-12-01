-- 003_billing_lemonsqueezy.sql
-- Replaces Paddle billing columns with Lemon Squeezy equivalents.

alter table workspaces
  drop column if exists paddle_customer_id,
  drop column if exists paddle_subscription_id;

alter table workspaces
  add column if not exists lemonsqueezy_customer_id      text,
  add column if not exists lemonsqueezy_subscription_id  text;
