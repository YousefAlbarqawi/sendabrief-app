-- Track total SOPs ever created per workspace (not current count).
-- Used to enforce the Free plan's lifetime SOP limit — deleting does not reset
-- it. The number itself lives in plan-gates.ts (5 as of 2026-08-15, previously
-- 3); it is deliberately not encoded here so pricing changes stay a one-line
-- edit rather than a migration.

ALTER TABLE workspaces
  ADD COLUMN IF NOT EXISTS total_sops_created integer NOT NULL DEFAULT 0;
