-- A null sop_id means this draft, once approved, creates a brand-new SOP
-- instead of updating an existing one (see save-sop.ts / approve-sop-draft.ts).
alter table sop_drafts alter column sop_id drop not null;
