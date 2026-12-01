-- Raises the anonymous upload ceilings on /try, and makes them actually
-- reachable.
--
-- Two separate problems were capping uploads, only one of which was the
-- number in the app:
--
-- 1. /api/anon/{transcribe,document} accepted the file as a multipart request
--    body. Vercel caps a Serverless Function request body at 4.5 MB, so in
--    production anything larger was rejected by the platform before our code
--    ran — the advertised 25 MB only ever worked locally. The signed-in flow
--    never hit this because the browser uploads straight to Storage and only
--    a key is sent to the server. The anonymous flow now does the same, via
--    service-role-minted signed upload URLs (see anon-upload-url.ts), so this
--    bucket receives anonymous writes under an `anon/` prefix.
--
-- 2. The bucket itself was capped at 25 MB, which bounded documents even once
--    the transport was fixed.
--
-- Audio is deliberately NOT raised past 25 MB: Groq's Whisper endpoint
-- rejects anything larger, so a higher number here would just move the
-- failure later and make the error worse.

-- Documents: 25 MB -> 50 MB. Parsed text still has to fit the model's context
-- window, which extract-document-sop guards separately.
update storage.buckets
   set file_size_limit = 52428800  -- 50 MB
 where id = 'sop-document-uploads';

-- Audio: left at Groq's own ceiling. Recorded here so the next person doesn't
-- "fix" it upward and get opaque 413s back from the transcription API.
update storage.buckets
   set file_size_limit = 26214400  -- 25 MB, Groq Whisper's hard limit
 where id = 'sop-audio-uploads';

-- Anonymous uploads land under `anon/<uuid>/...` in the existing private
-- buckets. No RLS policy is added for them on purpose: a signed upload URL is
-- minted by the service-role client and authorises exactly one object path,
-- so the anon/authenticated roles still have no standing write access here.
-- The server deletes each file immediately after parsing; this sweeps
-- anything a client abandoned mid-flow.
create or replace function purge_abandoned_anon_uploads()
returns void
language plpgsql
security definer
set search_path = public, storage
as $$
begin
  delete from storage.objects
   where bucket_id in ('sop-document-uploads', 'sop-audio-uploads')
     and name like 'anon/%'
     and created_at < now() - interval '2 hours';
end;
$$;

revoke execute on function purge_abandoned_anon_uploads() from public;
revoke execute on function purge_abandoned_anon_uploads() from anon, authenticated;
