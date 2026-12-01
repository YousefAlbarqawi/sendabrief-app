-- ============================================================
-- Prefer a user-chosen workspace name at signup, when provided.
-- Falls back to full_name / email prefix as before.
-- ============================================================

create or replace function handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  new_workspace_id uuid;
begin
  insert into workspaces (name, owner_id)
  values (
    coalesce(
      nullif(trim(new.raw_user_meta_data->>'workspace_name'), ''),
      new.raw_user_meta_data->>'full_name',
      split_part(new.email, '@', 1),
      'My Workspace'
    ),
    new.id
  )
  returning id into new_workspace_id;

  insert into workspace_members (workspace_id, user_id, role)
  values (new_workspace_id, new.id, 'owner');

  return new;
end;
$$;
