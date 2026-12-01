-- RPC used by save-sop server action to atomically increment total_sops_created.
-- Called after a successful insert so the free-plan gate stays accurate.

CREATE OR REPLACE FUNCTION increment_workspace_sop_count(p_workspace_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE workspaces
  SET total_sops_created = total_sops_created + 1
  WHERE id = p_workspace_id;
$$;
