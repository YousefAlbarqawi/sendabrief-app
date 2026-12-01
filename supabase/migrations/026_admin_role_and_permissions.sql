-- Adds an 'admin' workspace role (full owner-like visibility, granted only
-- by the owner) and per-member permission flags for API access and client
-- sharing. Members invited to a specific team default to both flags off;
-- everyone else keeps today's behavior (both on) so existing workspaces are
-- unaffected. Also lets an invitation carry the intended role so the owner
-- can invite someone directly as an admin.

alter type member_role add value 'admin';

alter table workspace_members
  add column can_use_api boolean not null default true,
  add column can_share_with_clients boolean not null default true;

alter table invitations
  add column role text not null default 'member' check (role in ('member', 'admin'));
