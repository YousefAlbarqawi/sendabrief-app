-- invitations.role is a plain text + check constraint (026_admin_role_and_permissions.sql),
-- not the member_role enum, so it doesn't pick up the 'admin' -> 'manager'
-- rename automatically. Widen it to match the renamed/new roles.
do $$
declare
  v_constraint_name text;
begin
  select conname into v_constraint_name
  from pg_constraint
  where conrelid = 'invitations'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%role%';

  if v_constraint_name is not null then
    execute format('alter table invitations drop constraint %I', v_constraint_name);
  end if;

  alter table invitations add constraint invitations_role_check
    check (role in ('member', 'manager', 'editor'));
end;
$$;
