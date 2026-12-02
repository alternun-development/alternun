-- @alternun.io people administer every project, not only Alternun's own.
--
-- Until now the alternun.io domain rule granted partner_operator on the `alternun` enterprise
-- and project_moderator on every other one, so a project owned by another enterprise could be
-- moderated but not edited, and its clients could not be managed. From now on the rule grants
-- partner_operator everywhere.
--
-- New grants come from marketplace_sync_domain_memberships when the person opens the app.
-- Grants it already made are upgraded here in place; revoked ones stay revoked. A domain grant
-- is left as it is when the person already holds an active partner_operator membership on that
-- enterprise under the same identity.

begin;

update public.platform_admin_domains
set partner_role = 'partner_operator'
where domain = 'alternun.io';

with upgraded as (
  update public.project_memberships membership
  set role = 'partner_operator'
  where membership.granted_by_subject = 'domain:alternun.io'
    and membership.scope_type = 'enterprise'
    and membership.status = 'active'
    and membership.role = 'project_moderator'
    and not exists (
      select 1 from public.project_memberships other
      where other.member_issuer = membership.member_issuer
        and other.member_subject = membership.member_subject
        and other.enterprise_id = membership.enterprise_id
        and other.scope_type = 'enterprise'
        and other.status = 'active'
        and other.role = 'partner_operator'
    )
  returning membership.*
)
insert into public.admin_audit_log (
  actor_issuer, actor_subject, actor_roles, action, target_type, target_id,
  enterprise_id, request_id, result, after_state
)
select
  'system', 'domain:alternun.io', '{}'::text[], 'membership.domain_role_upgraded',
  'project_membership', upgraded.id, upgraded.enterprise_id,
  'migration-20261202-0001', 'allowed', to_jsonb(upgraded)
from upgraded;

commit;
