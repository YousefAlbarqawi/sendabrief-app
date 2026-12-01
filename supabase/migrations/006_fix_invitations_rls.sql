-- Fix: "invited email can read invitation" policy used a subquery on auth.users
-- which the authenticated role cannot access. Replace with auth.email() builtin.

drop policy "invited email can read invitation" on invitations;

create policy "invited email can read invitation"
  on invitations for select
  using (email = auth.email());
