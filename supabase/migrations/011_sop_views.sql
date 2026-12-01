-- Task 22: SOP View Analytics
-- Tracks every view of a SOP (authenticated user or anonymous via share link)

CREATE TABLE sop_views (
  id          uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  sop_id      uuid        NOT NULL REFERENCES sops(id) ON DELETE CASCADE,
  workspace_id uuid       NOT NULL,
  viewer_id   uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  viewed_at   timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX idx_sop_views_sop_id      ON sop_views(sop_id);
CREATE INDEX idx_sop_views_workspace_id ON sop_views(workspace_id);
CREATE INDEX idx_sop_views_viewed_at   ON sop_views(viewed_at);

ALTER TABLE sop_views ENABLE ROW LEVEL SECURITY;

-- Workspace members can read view analytics for SOPs in their workspace
CREATE POLICY "workspace_members_can_read_sop_views"
ON sop_views FOR SELECT
USING (workspace_id = my_workspace_id());

-- Authenticated users can record a view
CREATE POLICY "authenticated_users_can_insert_sop_views"
ON sop_views FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

-- Service role can insert anonymous views (share page, no session)
-- Handled via service-role client in the track action, bypasses RLS
