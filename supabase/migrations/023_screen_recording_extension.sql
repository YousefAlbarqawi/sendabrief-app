-- ── Screen Recording input: extension auth + capture sessions + screenshots ──
-- Supports the Chrome extension (click-capture SOP generation + live voice
-- narration). See SCREEN_RECORDING_INPUT_OVERVIEW.md / VOICE_NARRATION_INPUT_OVERVIEW.md.

-- ── Storage: annotated screenshots ──────────────────────────────────────────
-- Public bucket (mirrors workspace-logos in 013_branding.sql) so annotated
-- step screenshots render on public share links; write restricted to the
-- uploader's own {user_id}/... folder via RLS, same as every other bucket
-- in this codebase.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sop-recording-screenshots',
  'sop-recording-screenshots',
  true,
  8388608,  -- 8 MB per screenshot
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do nothing;

create policy "Recording screenshots: users upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'sop-recording-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Recording screenshots: users read own files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'sop-recording-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Recording screenshots: users delete own files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'sop-recording-screenshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ── Extension auth tokens ───────────────────────────────────────────────────
-- The extension runs in a different origin than the Next.js app, so it can't
-- use the session cookie. It authenticates with a bearer token, minted from
-- the web app (while the user is logged in via normal cookie auth) and pasted
-- into the extension's popup during setup. Free for everyone, no plan gate
-- (unlike api_keys, which is Agency-plan-only and wouldn't fit this input's
-- "free for everyone" requirement).

create table if not exists extension_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  token_hash text not null unique,
  name text not null default 'Chrome extension',
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create index if not exists extension_tokens_user_id_idx on extension_tokens(user_id);
create index if not exists extension_tokens_token_hash_idx on extension_tokens(token_hash);

alter table extension_tokens enable row level security;

create policy "Extension tokens: users manage their own"
  on extension_tokens for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ── Recording sessions ──────────────────────────────────────────────────────
-- One row per finished capture session uploaded by the extension. Steps are
-- stored in the same SopStep jsonb shape used by sops.steps, so importing a
-- session into a draft is a straight copy.

create table if not exists recording_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  title text not null default 'Untitled recording',
  status text not null default 'completed' check (status in ('processing', 'completed', 'failed')),
  steps jsonb not null default '[]'::jsonb,
  source_url text,
  created_at timestamptz not null default now(),
  imported_at timestamptz
);

create index if not exists recording_sessions_user_id_idx on recording_sessions(user_id);
create index if not exists recording_sessions_workspace_id_idx on recording_sessions(workspace_id);

alter table recording_sessions enable row level security;

create policy "Recording sessions: users manage their own"
  on recording_sessions for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
