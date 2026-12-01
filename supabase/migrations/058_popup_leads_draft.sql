-- Lets the /try exit-intent popup's "link back to this draft" email actually
-- restore the draft, on any device, rather than only working if the same
-- browser tab that generated it still has it in localStorage.
--
-- The lead row's own `id` (already a random uuid, see migration 057) doubles
-- as the opaque token in the email link (/try?draft=<id>) — no separate
-- token column needed. Nullable because existing rows and any future insert
-- that fails to snapshot a draft (e.g. storage was cleared client-side
-- between generating and submitting the popup) still record the lead.

alter table popup_leads add column draft jsonb;
