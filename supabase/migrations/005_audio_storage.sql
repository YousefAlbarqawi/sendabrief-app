-- ── Task 15: Audio / video upload storage ──────────────────────────────────
-- Private bucket for temporary audio/video files.
-- Files are downloaded server-side, transcribed via Whisper, then deleted.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sop-audio-uploads',
  'sop-audio-uploads',
  false,
  26214400,  -- 25 MB (Whisper API hard limit)
  array[
    'audio/mpeg',
    'audio/mp3',
    'audio/mp4',
    'audio/x-m4a',
    'audio/m4a',
    'audio/wav',
    'audio/x-wav',
    'audio/webm',
    'video/mp4',
    'video/webm',
    'video/mpeg'
  ]
)
on conflict (id) do nothing;

-- Users may only access files inside their own folder ({user_id}/...)

create policy "Audio: users upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'sop-audio-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Audio: users read own files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'sop-audio-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Audio: users delete own files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'sop-audio-uploads'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
