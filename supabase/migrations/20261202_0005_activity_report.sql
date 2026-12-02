-- Activity report of the marketplace up to now, for the admin "Reportes" tab and its email:
-- platform totals (people, Airs, Airs reports, medals, clients, codes, comments), then each
-- project and each enterprise. Counts and sums only, never personal data. p_since marks the
-- "recent" window; rows only for testnet are left out unless p_include_testnet.
create or replace function public.marketplace_activity_report(
  p_since timestamptz,
  p_include_testnet boolean default false
) returns jsonb
language sql
stable
security definer
set search_path = public
as $$
with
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
medal_awards as (
  select um.*, pm.project_id, pm.honor_recipe_id
  from public.user_medals um
  join public.project_medals pm on pm.id = um.medal_id
  where um.revoked_at is null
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
  from visible_projects p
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
  from visible_enterprises e
)
select jsonb_build_object(
  'generatedAt', now(),
  'since', p_since,
  'totals', jsonb_build_object(
    'people', (select count(*) from public.users),
    'peopleRecent', (select count(*) from public.users u where u.created_at >= p_since),
    'airsIssued', (select coalesce(sum(l.airs_delta), 0) from public.airs_ledger_entries l
                   where l.airs_delta > 0),
    'airsIssuedRecent', (select coalesce(sum(l.airs_delta), 0) from public.airs_ledger_entries l
                         where l.airs_delta > 0 and l.recorded_at >= p_since),
    'airsBySource', coalesce((
      select jsonb_agg(jsonb_build_object('source', s.source_kind, 'entries', s.entries, 'airs', s.airs)
                       order by s.airs desc)
      from (select l.source_kind, count(*) as entries, sum(l.airs_delta) as airs
            from public.airs_ledger_entries l where l.airs_delta > 0 group by l.source_kind) s
    ), '[]'::jsonb),
    'airsReportsByStatus', coalesce((
      select jsonb_agg(jsonb_build_object('status', s.status, 'count', s.n, 'airs', s.airs)
                       order by s.n desc)
      from (select r.status, count(*) as n, coalesce(sum(r.amount), 0) as airs
            from public.airs_reports r group by r.status) s
    ), '[]'::jsonb),
    'medalsAwarded', (select count(*) from medal_awards),
    'medalsAwardedRecent', (select count(*) from medal_awards m where m.awarded_at >= p_since),
    'honorsPending', (select count(*) from public.honor_award_grants g where g.status = 'pending'),
    'projectClients', (select count(*) from public.project_participants x where x.status = 'active'),
    'enterpriseClients', (select count(distinct c.email) from public.enterprise_clients c),
    'invitationsPending', (select count(*) from public.project_client_invitations i
                           where i.status = 'pending'),
    'codesCreated', (select count(*) from public.honor_award_claim_codes),
    'codesRedeemed', (select count(*) from public.honor_award_claim_redemptions),
    'comments', (select count(*) from public.project_comments c where c.status = 'visible'),
    'projects', (select count(*) from visible_projects),
    'projectsPublished', (select count(*) from visible_projects p where p.status = 'published'),
    'enterprises', (select count(*) from visible_enterprises e where e.parent_enterprise_id is null),
    'subBrands', (select count(*) from visible_enterprises e where e.parent_enterprise_id is not null)
  ),
  'projects', coalesce((select jsonb_agg(row order by slug) from project_rows), '[]'::jsonb),
  'enterprises', coalesce((select jsonb_agg(row order by display_name) from enterprise_rows), '[]'::jsonb)
);
$$;

revoke all on function public.marketplace_activity_report(timestamptz, boolean)
  from public, anon, authenticated;
grant execute on function public.marketplace_activity_report(timestamptz, boolean) to service_role;
