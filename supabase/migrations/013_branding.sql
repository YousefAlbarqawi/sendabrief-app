-- Migration 013: Agency white-label branding
-- Adds brand_logo_url and brand_color to workspaces.
-- Creates a public workspace-logos storage bucket with owner-scoped write access.

-- ── Workspace branding columns ─────────────────────────────────────────────────

ALTER TABLE workspaces
  ADD COLUMN IF NOT EXISTS brand_logo_url  TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS brand_color     TEXT DEFAULT NULL;

-- ── Storage bucket: workspace-logos ───────────────────────────────────────────
-- Public bucket so the PDF renderer can fetch logos via their public URL.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'workspace-logos',
  'workspace-logos',
  true,                          -- public: logo URLs embedded in exported PDFs
  1048576,                       -- 1 MB max per file
  ARRAY['image/png', 'image/svg+xml', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- ── Storage RLS policies ───────────────────────────────────────────────────────
-- Files stored under {workspace_id}/logo.{ext}
-- Only the workspace owner can upload / delete.
-- Anyone (including the PDF renderer) can read (bucket is public).

-- Upload policy: authenticated users can insert into their own workspace folder.
CREATE POLICY "workspace_owner_upload_logo"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'workspace-logos'
  AND (storage.foldername(name))[1] = (
    SELECT w.id::text
    FROM workspaces w
    WHERE w.owner_id = auth.uid()
      AND w.id::text = (storage.foldername(name))[1]
    LIMIT 1
  )
);

-- Update policy: allow replace (same path).
CREATE POLICY "workspace_owner_update_logo"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'workspace-logos'
  AND (storage.foldername(name))[1] = (
    SELECT w.id::text
    FROM workspaces w
    WHERE w.owner_id = auth.uid()
      AND w.id::text = (storage.foldername(name))[1]
    LIMIT 1
  )
);

-- Delete policy: owner can remove their workspace logo.
CREATE POLICY "workspace_owner_delete_logo"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'workspace-logos'
  AND (storage.foldername(name))[1] = (
    SELECT w.id::text
    FROM workspaces w
    WHERE w.owner_id = auth.uid()
      AND w.id::text = (storage.foldername(name))[1]
    LIMIT 1
  )
);
