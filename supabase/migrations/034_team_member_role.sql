-- Per-team role, replicating SweetProcess's Team Manager / Team Member /
-- Read Only Member distinction. Scoped to (team, user) - someone can be a
-- Manager on one team and Read Only on another.
--
-- Manager: can approve drafts submitted within the team, add/remove staff
--   from the team.
-- Member (default): can create draft edits to documents in the team.
-- Read Only: can view documents in the team, cannot edit at all.

create type team_member_role as enum ('manager', 'member', 'read_only');

alter table team_members
  add column role team_member_role not null default 'member';
