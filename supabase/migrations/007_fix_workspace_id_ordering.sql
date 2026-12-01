-- Fix my_workspace_id() to be deterministic.
-- Without ORDER BY, multiple workspace memberships return a random row.
-- Order by joined_at ASC so the first-joined (original or invited) workspace wins.

create or replace function my_workspace_id()
returns uuid language sql stable security definer set search_path = public as $$
  select workspace_id
  from workspace_members
  where user_id = auth.uid()
  order by joined_at asc
  limit 1;
$$;
