-- SECURITY FIX: api_keys, webhooks, and webhook_deliveries were created with
-- RLS disabled on the assumption that only the server-side service-role
-- client would ever query them - but the anon/authenticated Postgres roles
-- still had default SELECT/INSERT/UPDATE/DELETE grants on these tables, so
-- anyone with the public anon key (shipped in every client bundle) could
-- read/write them directly via PostgREST, including webhooks.secret in
-- plaintext. service_role has BYPASSRLS, so this changes nothing for the
-- app's own server actions - it only blocks direct client access.

alter table api_keys enable row level security;
alter table webhooks enable row level security;
alter table webhook_deliveries enable row level security;

revoke all on api_keys, webhooks, webhook_deliveries from anon, authenticated;
