-- Migration 010: scheduled_plan
-- Tracks a pending plan change (downgrade) that takes effect at the next billing date.
-- NULL means no scheduled change. Set alongside plan_expires_at when a downgrade is detected
-- in the subscription_updated webhook. Cleared when the downgrade takes effect.

ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS scheduled_plan text DEFAULT NULL;
