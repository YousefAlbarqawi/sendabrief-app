-- Add onboarding_skipped flag to workspaces
-- Used to determine whether a new user should be redirected to the onboarding flow.
ALTER TABLE workspaces
  ADD COLUMN IF NOT EXISTS onboarding_skipped boolean NOT NULL DEFAULT false;
