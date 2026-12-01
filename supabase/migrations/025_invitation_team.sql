-- Allow an invitation to optionally target a specific team (within the
-- invited workspace) and carry the invitee's display name, so that when the
-- invite is accepted the person is auto-added to that team as well.

alter table invitations
  add column team_id uuid references teams(id) on delete set null,
  add column invitee_name text;

create index invitations_team_id_idx on invitations(team_id);
