-- Add definitions (glossary of terms) to sops and sop_versions.
-- Distinct from `notes` (policy/operational guidance) - this is vocabulary:
-- an array of { term, definition } pairs for jargon used in the SOP that
-- isn't self-explanatory to someone outside the process.

ALTER TABLE public.sops
  ADD COLUMN IF NOT EXISTS definitions JSONB NOT NULL DEFAULT '[]';

ALTER TABLE public.sop_versions
  ADD COLUMN IF NOT EXISTS definitions JSONB NOT NULL DEFAULT '[]';
