-- Account-wide role model: Owner / Manager / Editor / Member.
--
-- 'admin' (added in 026_admin_role_and_permissions.sql) is renamed in place
-- to 'manager' - same meaning (account-wide access + approval rights), new
-- name. 'editor' is new: account-wide access, no approval rights (see
-- sop_drafts in a later migration).
--
-- No per-seat billing in this product, so there is no separate "Billing
-- Administrator" flag - billing access is Owner/Manager only, same as
-- everything else that isn't scoped to a single team.

alter type member_role rename value 'admin' to 'manager';
alter type member_role add value 'editor';
