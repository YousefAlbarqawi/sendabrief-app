create type sop_grant_role as enum ('manager', 'editor', 'read_only');

alter table sop_grants alter column role drop default;

alter table sop_grants
  alter column role type sop_grant_role
  using (
    case role::text
      when 'member' then 'editor'
      else role::text
    end
  )::sop_grant_role;

alter table sop_grants alter column role set default 'editor';
