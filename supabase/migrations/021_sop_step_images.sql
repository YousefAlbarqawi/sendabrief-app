-- ── Manual writing / rich-text: step-embedded image storage ────────────────
-- Public bucket for images embedded inside SOP step rich-text bodies
-- (step.richText <img> tags) — mirrors workspace-logos in 013_branding.sql:
-- public read (so images render on public share links), write restricted
-- to the uploader's own {user_id}/... folder via RLS.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sop-step-images',
  'sop-step-images',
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

-- Users may only access files inside their own folder ({user_id}/...)

create policy "Step images: users upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'sop-step-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Step images: users read own files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'sop-step-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Step images: users delete own files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'sop-step-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
