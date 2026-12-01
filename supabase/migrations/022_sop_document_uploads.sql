-- ── Document upload input: temp source files + extracted media storage ─────
--
-- 1. sop-document-uploads: PRIVATE. Temporary storage for uploaded raw
--    PDF/DOCX/PPTX source files. Downloaded server-side, parsed, then
--    deleted (same lifecycle as sop-audio-uploads) — never needs to be
--    publicly readable, so stays RLS-scoped to the uploader's own
--    {user_id}/... folder, following 005_audio_storage.sql.
-- 2. sop-document-media: PUBLIC. Images/diagrams extracted FROM those
--    source files (via mammoth's image handler for DOCX) and referenced
--    permanently from a saved SOP step's `extractedMediaUrl`. Public so
--    they render on public share links — mirrors workspace-logos in
--    013_branding.sql; write still restricted to the uploader via RLS.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sop-document-uploads',
  'sop-document-uploads',
  false,
  26214400,  -- 25 MB
  array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]
)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sop-document-media',
  'sop-document-media',
  true,
  5242880,  -- 5 MB per image
  array[
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif'
  ]
)
on conflict (id) do nothing;

-- ── sop-document-uploads policies ───────────────────────────────────────────

create policy "Document uploads: users upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'sop-document-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Document uploads: users read own files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'sop-document-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Document uploads: users delete own files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'sop-document-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ── sop-document-media policies ─────────────────────────────────────────────

create policy "Document media: users upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'sop-document-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Document media: users read own files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'sop-document-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Document media: users delete own files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'sop-document-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
