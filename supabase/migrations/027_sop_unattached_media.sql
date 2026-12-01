-- Add unattached_media to sops.
-- Holds images extracted from an uploaded document that the user hasn't
-- attached to a specific step (or deleted) yet - see extract-document-sop.ts.
-- Distinct from a step's own `extractedMediaUrl` (inside the `steps` jsonb),
-- which is only ever set by an explicit user action in the editor, never by
-- the AI extraction step itself.

ALTER TABLE public.sops
  ADD COLUMN IF NOT EXISTS unattached_media JSONB NOT NULL DEFAULT '[]';
