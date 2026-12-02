-- Production totals of the activity report leave out test-only (testnet_only) projects and
-- enterprises, as its project and enterprise tables already do: their medals, Airs reports and
-- ledger Airs, clients, invitations, comments, codes and awards are no longer counted on the
-- platform. Archived projects keep their history in the totals. Enterprise and project scopes
-- are unchanged. Same signature as 20261202_0006, so the API needs no change.
create or replace function public.marketplace_activity_report(
  p_since timestamptz,
  p_include_testnet boolean default false,
  p_enterprise_id uuid default null,
  p_project_id uuid default null
) returns jsonb
language sql
stable
security definer
set search_path = public
as $$
with
scope as (
  select case
    when p_project_id is not null then 'project'
    when p_enterprise_id is not null then 'enterprise'
    else 'platform'
  end as kind
),
visible_projects as (
  select p.*
  from public.projects p
  where p.status <> 'archived' and (p_include_testnet or not coalesce(p.testnet_only, false))
),
visible_enterprises as (
  select e.*
  from public.enterprises e
  where e.status <> 'archived' and (p_include_testnet or not coalesce(e.testnet_only, false))
),
-- Test-only projects and enterprises: production totals never count their activity.
test_projects as (
  select p.id from public.projects p
  where not p_include_testnet and coalesce(p.testnet_only, false)
),
test_enterprises as (
  select e.id from public.enterprises e
  where not p_include_testnet and coalesce(e.testnet_only, false)
),
scope_enterprises as (
  select e.*
  from visible_enterprises e, scope s
  where s.kind = 'platform'
     or (s.kind = 'enterprise' and (e.id = p_enterprise_id or e.parent_enterprise_id = p_enterprise_id))
),
scope_projects as (
  select p.*
  from visible_projects p, scope s
  where s.kind = 'platform'
     or (s.kind = 'project' and p.id = p_project_id)
     or (s.kind = 'enterprise' and exists (
          select 1 from public.enterprise_projects ep
          where ep.project_id = p.id and ep.is_primary
            and ep.enterprise_id in (select id from scope_enterprises)))
),
scope_name as (
  select case s.kind
    when 'enterprise' then (select e.display_name from scope_enterprises e where e.id = p_enterprise_id)
    when 'project' then (
      select coalesce(
        nullif(btrim(p.content -> p.default_locale ->> 'title'), ''),
        nullif(btrim(p.content -> 'es' ->> 'title'), ''),
        p.slug)
      from scope_projects p where p.id = p_project_id)
  end as name
  from scope s
),
medal_awards as (
  select um.*, pm.project_id, h.partner_enterprise_id
  from public.user_medals um
  join public.project_medals pm on pm.id = um.medal_id
  left join public.honor_award_recipes h on h.id = pm.honor_recipe_id
  where um.revoked_at is null
),
scoped_medal_awards as (
  select m.*
  from medal_awards m, scope s
  where (s.kind = 'platform'
         and (m.project_id is null or m.project_id not in (select id from test_projects))
         and (m.partner_enterprise_id is null
              or m.partner_enterprise_id not in (select id from test_enterprises)))
     or m.project_id in (select id from scope_projects)
     or m.partner_enterprise_id in (select id from scope_enterprises)
),
scoped_reports as (
  select r.*
  from public.airs_reports r
  left join public.project_medals pm on pm.id = r.medal_id
  left join public.honor_award_recipes h on h.id = pm.honor_recipe_id
  cross join scope s
  where (s.kind = 'platform'
         and (r.project_id is null or r.project_id not in (select id from test_projects))
         and (h.partner_enterprise_id is null
              or h.partner_enterprise_id not in (select id from test_enterprises)))
     or r.project_id in (select id from scope_projects)
     or h.partner_enterprise_id in (select id from scope_enterprises)
),
-- Airs given on the platform, without what test-only projects' reports released.
platform_ledger as (
  select l.*
  from public.airs_ledger_entries l
  where l.airs_delta > 0
    and coalesce(l.metadata ->> 'projectId', '') not in (select id::text from test_projects)
),
scoped_participants as (
  select x.*
  from public.project_participants x, scope s
  where x.status = 'active'
    and ((s.kind = 'platform' and x.project_id not in (select id from test_projects))
         or x.project_id in (select id from scope_projects))
),
scoped_invitations as (
  select i.*
  from public.project_client_invitations i, scope s
  where i.status = 'pending'
    and ((s.kind = 'platform' and i.project_id not in (select id from test_projects))
         or i.project_id in (select id from scope_projects))
),
scoped_comments as (
  select c.*
  from public.project_comments c, scope s
  where c.status = 'visible'
    and ((s.kind = 'platform' and c.project_id not in (select id from test_projects))
         or c.project_id in (select id from scope_projects))
),
scoped_codes as (
  select cc.*
  from public.honor_award_claim_codes cc, scope s
  where (s.kind = 'platform' and cc.enterprise_id not in (select id from test_enterprises))
     or cc.enterprise_id in (select id from scope_enterprises)
),
scoped_grants as (
  select g.*
  from public.honor_award_grants g
  join public.honor_award_recipes h on h.id = g.recipe_id
  cross join scope s
  where (s.kind = 'platform'
         and (h.partner_enterprise_id is null
              or h.partner_enterprise_id not in (select id from test_enterprises)))
     or h.partner_enterprise_id in (select id from scope_enterprises)
),
scoped_clients as (
  select c.*
  from public.enterprise_clients c, scope s
  where (s.kind = 'platform' and c.enterprise_id not in (select id from test_enterprises))
     or c.enterprise_id in (select id from scope_enterprises)
),
project_rows as (
  select jsonb_build_object(
    'id', p.id,
    'slug', p.slug,
    'title', coalesce(
      nullif(btrim(p.content -> p.default_locale ->> 'title'), ''),
      nullif(btrim(p.content -> 'es' ->> 'title'), ''),
      p.slug
    ),
    'status', p.status,
    'owner', (
      select e.display_name from public.enterprise_projects ep
      join public.enterprises e on e.id = ep.enterprise_id
      where ep.project_id = p.id and ep.is_primary limit 1
    ),
    'allies', coalesce((
      select jsonb_agg(e.display_name order by e.display_name)
      from public.enterprise_projects ep
      join visible_enterprises e on e.id = ep.enterprise_id
      where ep.project_id = p.id and not ep.is_primary
    ), '[]'::jsonb),
    'clients', (select count(*) from public.project_participants x
                where x.project_id = p.id and x.status = 'active'),
    'clientsRecent', (select count(*) from public.project_participants x
                      where x.project_id = p.id and x.status = 'active' and x.added_at >= p_since),
    'invitationsPending', (select count(*) from public.project_client_invitations i
                           where i.project_id = p.id and i.status = 'pending'),
    'airsReports', (select count(*) from public.airs_reports r where r.project_id = p.id),
    'airsReportsPending', (select count(*) from public.airs_reports r
                           where r.project_id = p.id
                             and r.status in ('draft', 'pending_approval', 'approved', 'awaiting_claim')),
    'airsReleased', (select coalesce(sum(r.amount), 0) from public.airs_reports r
                     where r.project_id = p.id and r.status = 'released'),
    'airsReleasedRecent', (select coalesce(sum(r.amount), 0) from public.airs_reports r
                           where r.project_id = p.id and r.status = 'released'
                             and r.released_at >= p_since),
    'medalsAwarded', (select count(*) from medal_awards m where m.project_id = p.id),
    'medalsAwardedRecent', (select count(*) from medal_awards m
                            where m.project_id = p.id and m.awarded_at >= p_since),
    'comments', (select count(*) from public.project_comments c
                 where c.project_id = p.id and c.status = 'visible'),
    'commentsPending', (select count(*) from public.project_comments c
                        where c.project_id = p.id and c.status = 'pending')
  ) as row, p.slug
  from scope_projects p
),
enterprise_rows as (
  select jsonb_build_object(
    'id', e.id,
    'slug', e.slug,
    'name', e.display_name,
    'status', e.status,
    'parent', (select pe.display_name from public.enterprises pe where pe.id = e.parent_enterprise_id),
    'projects', (select count(*) from public.enterprise_projects ep where ep.enterprise_id = e.id),
    'team', (select count(*) from public.project_memberships m
             where m.enterprise_id = e.id and m.scope_type = 'enterprise' and m.status = 'active'
               and coalesce(m.granted_by_subject, '') not like 'domain:%'),
    'clients', (select count(*) from public.enterprise_clients c where c.enterprise_id = e.id),
    'clientsRecent', (select count(*) from public.enterprise_clients c
                      where c.enterprise_id = e.id and c.first_seen_at >= p_since),
    'honorAwards', (select count(*) from public.honor_award_recipes h
                    where h.partner_enterprise_id = e.id and h.is_active),
    'honorsGiven', (select count(*) from public.honor_award_grants g
                    join public.honor_award_recipes h on h.id = g.recipe_id
                    where h.partner_enterprise_id = e.id and g.status <> 'revoked'),
    'honorsGivenRecent', (select count(*) from public.honor_award_grants g
                          join public.honor_award_recipes h on h.id = g.recipe_id
                          where h.partner_enterprise_id = e.id and g.status <> 'revoked'
                            and g.awarded_at >= p_since),
    'airsThroughHonors', (select coalesce(sum(r.amount), 0) from public.airs_reports r
                          join public.project_medals pm on pm.id = r.medal_id
                          join public.honor_award_recipes h on h.id = pm.honor_recipe_id
                          where h.partner_enterprise_id = e.id and r.status = 'released'),
    'codesCreated', (select count(*) from public.honor_award_claim_codes cc where cc.enterprise_id = e.id),
    'codesRedeemed', (select count(*) from public.honor_award_claim_redemptions cr
                      join public.honor_award_claim_codes cc on cc.id = cr.code_id
                      where cc.enterprise_id = e.id)
  ) as row, e.display_name
  from scope_enterprises e
)
select case
  when s.kind <> 'platform' and n.name is null then null
  else jsonb_build_object(
    'generatedAt', now(),
    'since', p_since,
    'scope', jsonb_build_object(
      'kind', s.kind,
      'id', coalesce(p_project_id, p_enterprise_id),
      'name', n.name
    ),
    'totals', jsonb_build_object(
      -- Platform only: people and the Airs ledger are not tied to one enterprise or project.
      'people', case when s.kind = 'platform' then (select count(*) from public.users) end,
      'peopleRecent', case when s.kind = 'platform' then
        (select count(*) from public.users u where u.created_at >= p_since) end,
      'airsIssued', case when s.kind = 'platform' then
        (select coalesce(sum(l.airs_delta), 0) from platform_ledger l)
        else (select coalesce(sum(r.amount), 0) from scoped_reports r where r.status = 'released') end,
      'airsIssuedRecent', case when s.kind = 'platform' then
        (select coalesce(sum(l.airs_delta), 0) from platform_ledger l where l.recorded_at >= p_since)
        else (select coalesce(sum(r.amount), 0) from scoped_reports r
              where r.status = 'released' and r.released_at >= p_since) end,
      'airsBySource', case when s.kind = 'platform' then coalesce((
        select jsonb_agg(jsonb_build_object('source', x.source_kind, 'entries', x.entries, 'airs', x.airs)
                         order by x.airs desc)
        from (select l.source_kind, count(*) as entries, sum(l.airs_delta) as airs
              from platform_ledger l group by l.source_kind) x
      ), '[]'::jsonb) else '[]'::jsonb end,
      'airsReportsByStatus', coalesce((
        select jsonb_agg(jsonb_build_object('status', x.status, 'count', x.n, 'airs', x.airs)
                         order by x.n desc)
        from (select r.status, count(*) as n, coalesce(sum(r.amount), 0) as airs
              from scoped_reports r group by r.status) x
      ), '[]'::jsonb),
      'medalsAwarded', (select count(*) from scoped_medal_awards),
      'medalsAwardedRecent', (select count(*) from scoped_medal_awards m where m.awarded_at >= p_since),
      'honorsPending', (select count(*) from scoped_grants g where g.status = 'pending'),
      'projectClients', (select count(*) from scoped_participants),
      'enterpriseClients', (select count(distinct c.email) from scoped_clients c),
      'invitationsPending', (select count(*) from scoped_invitations),
      'codesCreated', (select count(*) from scoped_codes),
      'codesRedeemed', (select count(*) from public.honor_award_claim_redemptions cr
                        where cr.code_id in (select id from scoped_codes)),
      'comments', (select count(*) from scoped_comments),
      'projects', (select count(*) from scope_projects),
      'projectsPublished', (select count(*) from scope_projects p where p.status = 'published'),
      'enterprises', (select count(*) from scope_enterprises e
                      where e.parent_enterprise_id is null
                         or e.parent_enterprise_id not in (select id from scope_enterprises)),
      'subBrands', (select count(*) from scope_enterprises e
                    where e.parent_enterprise_id in (select id from scope_enterprises))
    ),
    'projects', coalesce((select jsonb_agg(row order by slug) from project_rows), '[]'::jsonb),
    'enterprises', coalesce((select jsonb_agg(row order by display_name) from enterprise_rows), '[]'::jsonb)
  )
end
from scope s, scope_name n;
$$;

revoke all on function public.marketplace_activity_report(timestamptz, boolean, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.marketplace_activity_report(timestamptz, boolean, uuid, uuid)
  to service_role;
