-- ── Content Review Cycles ────────────────────────────────────────────────
-- Owner-driven, scheduled re-verification, distinct from reader-driven
-- read-confirmation (sop_acknowledgements). Builds on the existing
-- verified_at column (already separate from updated_at) rather than a
-- parallel schema: adds a cadence, an assigned verifier, and a computed
-- due date.

create type review_cadence as enum ('weekly', 'monthly', 'quarterly', 'yearly', 'none');

alter table sops add column if not exists review_cadence review_cadence not null default 'none';
alter table sops add column if not exists assigned_verifier_id uuid references auth.users(id) on delete set null;
alter table sops add column if not exists review_due_at timestamptz;

create index if not exists sops_review_due_at_idx on sops(review_due_at) where review_due_at is not null;
create index if not exists sops_assigned_verifier_id_idx on sops(assigned_verifier_id) where assigned_verifier_id is not null;
