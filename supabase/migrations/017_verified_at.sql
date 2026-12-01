-- Add verified_at to sops.
-- Tracks when a human last confirmed this SOP still reflects reality
-- (distinct from updated_at which tracks content edits).
-- Defaults to created_at so existing SOPs aren't immediately flagged stale.

ALTER TABLE public.sops
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Back-fill existing rows: treat updated_at as the last-verified moment.
UPDATE public.sops SET verified_at = updated_at WHERE verified_at = NOW();
