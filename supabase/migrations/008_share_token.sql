-- Add share_token to sops for read-only public sharing (Task 19)
ALTER TABLE sops
  ADD COLUMN share_token TEXT UNIQUE DEFAULT NULL;

-- Allow unauthenticated reads of SOPs that have a share_token set
-- This policy is additive — the existing workspace-scoped SELECT policy still applies for authenticated users
CREATE POLICY "Public read by share_token" ON sops
  FOR SELECT
  USING (share_token IS NOT NULL);
