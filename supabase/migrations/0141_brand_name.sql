-- Migration 014: Add brand_name to workspaces
-- Allows Agency workspaces to set a display name separate from their workspace name.
-- Used in PDF export footers in place of "Sendabrief" or workspace name.

ALTER TABLE workspaces
  ADD COLUMN IF NOT EXISTS brand_name TEXT DEFAULT NULL;
