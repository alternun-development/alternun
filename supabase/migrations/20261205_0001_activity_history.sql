-- History of actions of an enterprise or a project, for the "History" sub-tab of its report: Airs
-- and honor awards sent, decisions on them, awards granted or revoked, claim codes. Read from
-- admin_audit_log (what was done, by whom, with which roles) and the tables each entry points to.
--
-- Scope matches marketplace_activity_report: an enterprise covers its sub-brands and the projects
-- it owns (the primary link in enterprise_projects), a project covers itself. An entry is in scope
-- when it was recorded for that enterprise or project, or when the Airs report or the honor award
-- it is about belongs to that project. Only allowed actions are listed. Testnet-only enterprises
-- and projects are left out unless p_include_testnet is true.
--
-- The desk writes two entries per award sent (honor_award.sent and airs_report.submitted): the
-- desk one is listed and the other is dropped, so each Airs shows once. Steps the platform does on
-- its own (auto approval, release, claim) are not listed; the detail shows them as steps.
--
-- Everything is read only and for service_role (the API authorizes the caller).

create or replace function public.marketplace_history_kind(p_action text, p_has_medal boolean)
returns text
language sql
immutable
set search_path = pg_catalog, public
as $$
  select case p_action
    when 'airs_report.submitted' then
      case when coalesce(p_has_medal, false) then 'honor_award_sent' else 'airs_sent' end
    when 'honor_award.sent' then 'honor_award_sent'
    when 'honor_award.airs_sent' then 'airs_sent'
    when 'airs_report.approved' then 'airs_approved'
    when 'airs_report.rejected' then 'airs_rejected'
    when 'airs_report.cancelled' then 'airs_cancelled'
    when 'airs_report.reversed' then 'airs_reversed'
    when 'honor_award.granted' then 'honor_award_granted'
    when 'honor_award.revoked' then 'honor_award_revoked'
    when 'honor_award.code_created' then 'code_created'
    when 'honor_award.code_revoked' then 'code_revoked'
  end
$$;

-- Email, name and Authentik username of an account; the given email and name fill what the
-- account lacks. Without an account id only the given values come back (never guessed by email).
create or replace function public.marketplace_history_person(
  p_user_id text,
  p_email text,
  p_name text
) returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'email', coalesce(nullif(btrim(u.email), ''), nullif(btrim(p_email), '')),
    'name', coalesce(nullif(btrim(u.name), ''), nullif(btrim(p_name), '')),
    'username', coalesce(
      nullif(btrim(u.raw_claims ->> 'username'), ''),
      nullif(btrim(u.raw_claims ->> 'preferred_username'), '')
    )
  )
  from (select 1) one
  left join public.users u on p_user_id is not null and u.id::text = p_user_id
$$;

-- Who did an audited action: the account behind the actor identity, and the roles they acted with.
-- The identity is the sign-in (issuer and subject), the Authentik UUID, the app session of a global
-- admin ("airs-user:<id>") or the one a membership was granted to, tried in that order.
create or replace function public.marketplace_history_actor(
  p_issuer text,
  p_subject text,
  p_roles text[]
) returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'email', nullif(btrim(u.email), ''),
    'name', nullif(btrim(u.name), ''),
    'username', coalesce(
      nullif(btrim(u.raw_claims ->> 'username'), ''),
      nullif(btrim(u.raw_claims ->> 'preferred_username'), '')
    ),
    'roles', to_jsonb(coalesce(p_roles, '{}'::text[])),
    'system', coalesce(p_issuer, '') = 'system'
  )
  from (
    select case when coalesce(p_issuer, '') = 'system' or p_subject is null then null else coalesce(
      (select x.id::text from public.users x where x.iss = p_issuer and x.sub = p_subject limit 1),
      (select x.id::text from public.users x
        where p_subject like 'airs-user:%' and x.id::text = substr(p_subject, 11) limit 1),
      (select m.member_user_id from public.project_memberships m
        where m.member_issuer = p_issuer and m.member_subject = p_subject
          and m.member_user_id is not null
        order by m.created_at desc limit 1),
      (select x.id::text from public.users x where x.raw_claims ->> 'uuid' = p_subject limit 1)
    ) end as id
  ) resolved
  left join public.users u on u.id::text = resolved.id
$$;

-- The audit entries in the scope, newest first not guaranteed: callers order them.
create or replace function public.marketplace_history_entries(
  p_include_testnet boolean default false,
  p_enterprise_id uuid default null,
  p_project_id uuid default null
) returns setof public.admin_audit_log
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
with
scope_enterprises as (
  select e.id
  from public.enterprises e
  where p_project_id is null and p_enterprise_id is not null
    and (e.id = p_enterprise_id or e.parent_enterprise_id = p_enterprise_id)
    and (p_include_testnet or not coalesce(e.testnet_only, false))
),
scope_projects as (
  select p.id
  from public.projects p
  where (p_include_testnet or not coalesce(p.testnet_only, false))
    and (
      p.id = p_project_id
      or (p_project_id is null and exists (
        select 1 from public.enterprise_projects ep
        where ep.project_id = p.id and ep.is_primary
          and ep.enterprise_id in (select id from scope_enterprises)
      ))
    )
),
scoped as (
  select a.*
  from public.admin_audit_log a
  where a.result = 'allowed'
    and a.action in (
      'airs_report.submitted', 'airs_report.approved', 'airs_report.rejected',
      'airs_report.cancelled', 'airs_report.reversed',
      'honor_award.sent', 'honor_award.airs_sent', 'honor_award.granted',
      'honor_award.revoked', 'honor_award.code_created', 'honor_award.code_revoked'
    )
    and (
      a.enterprise_id in (select id from scope_enterprises)
      or a.project_id in (select id from scope_projects)
      or (
        a.target_type = 'airs_report'
        and a.target_id in (
          select r.id from public.airs_reports r
          where r.project_id in (select id from scope_projects)
        )
      )
      or (
        a.target_type = 'honor_award_grant'
        and a.target_id in (
          select g.id from public.honor_award_grants g
          join public.honor_award_recipes recipe on recipe.id = g.recipe_id
          where recipe.project_id in (select id from scope_projects)
            -- The award itself belongs to the enterprise: a revocation, or a grant by a global
            -- admin, carries no enterprise on its entry, and the award may have no project.
            or recipe.partner_enterprise_id in (select id from scope_enterprises)
        )
      )
      or (
        a.target_type = 'honor_award_claim_code'
        and a.target_id in (
          select c.id from public.honor_award_claim_codes c
          join public.honor_award_recipes recipe on recipe.id = c.recipe_id
          where recipe.project_id in (select id from scope_projects)
        )
      )
    )
)
select s.*
from scoped s
where not (
  s.action = 'airs_report.submitted'
  and exists (
    select 1 from scoped d
    where d.target_id = s.target_id
      and d.action in ('honor_award.sent', 'honor_award.airs_sent')
  )
)
$$;

create or replace function public.marketplace_history_scope_exists(
  p_include_testnet boolean,
  p_enterprise_id uuid,
  p_project_id uuid
) returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select case
    when p_project_id is not null then exists (
      select 1 from public.projects p
      where p.id = p_project_id and (p_include_testnet or not coalesce(p.testnet_only, false))
    )
    when p_enterprise_id is not null then exists (
      select 1 from public.enterprises e
      where e.id = p_enterprise_id and (p_include_testnet or not coalesce(e.testnet_only, false))
    )
    else false
  end
$$;

-- One entry as the list shows it.
create or replace function public.marketplace_history_item(p_entry_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select jsonb_build_object(
    'id', a.id,
    'kind', public.marketplace_history_kind(a.action, r.medal_id is not null),
    'occurredAt', a.occurred_at,
    'actor', public.marketplace_history_actor(a.actor_issuer, a.actor_subject, a.actor_roles),
    'recipient', case
      when r.id is not null then
        public.marketplace_history_person(r.recipient_user_id, r.recipient_email, r.recipient_name)
      when g.recipient_type = 'user' then public.marketplace_history_person(g.user_id, null, null)
      when g.recipient_type = 'enterprise' then
        jsonb_build_object('email', null, 'name', ge.display_name, 'username', null)
    end,
    'amount', r.amount,
    'status', coalesce(r.status, g.status, case
      when c.id is null then null
      when c.revoked_at is not null then 'revoked'
      when c.expires_at <= timezone('utc', now()) then 'expired'
      else 'active' end),
    'title', coalesce(r.concept, recipe.title),
    'enterpriseName', e.display_name,
    'projectName', coalesce(
      nullif(btrim(pr.content -> pr.default_locale ->> 'title'), ''),
      nullif(btrim(pr.content -> 'es' ->> 'title'), ''),
      pr.slug
    )
  )
  from public.admin_audit_log a
  left join public.airs_reports r on a.target_type = 'airs_report' and r.id = a.target_id
  left join public.honor_award_grants g
    on a.target_type = 'honor_award_grant' and g.id = a.target_id
  left join public.honor_award_claim_codes c
    on a.target_type = 'honor_award_claim_code' and c.id = a.target_id
  left join public.honor_award_recipes recipe on recipe.id = coalesce(g.recipe_id, c.recipe_id)
  left join public.enterprises ge on ge.id = g.enterprise_id
  left join public.enterprises e on e.id = a.enterprise_id
  left join public.projects pr
    on pr.id = coalesce(a.project_id, r.project_id, recipe.project_id)
  where a.id = p_entry_id
$$;

create or replace function public.marketplace_activity_history(
  p_include_testnet boolean default false,
  p_enterprise_id uuid default null,
  p_project_id uuid default null,
  p_limit integer default 30,
  p_offset integer default 0
) returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_items jsonb;
begin
  if not public.marketplace_history_scope_exists(p_include_testnet, p_enterprise_id, p_project_id) then
    return null;
  end if;

  -- One more than asked for tells whether there is a next page.
  select coalesce(jsonb_agg(public.marketplace_history_item(page.id) order by page.rank), '[]'::jsonb)
  into v_items
  from (
    select e.id, row_number() over (order by e.occurred_at desc, e.id desc) as rank
    from public.marketplace_history_entries(p_include_testnet, p_enterprise_id, p_project_id) e
    order by e.occurred_at desc, e.id desc
    limit v_limit + 1 offset v_offset
  ) page;

  return jsonb_build_object(
    'items', case when jsonb_array_length(v_items) > v_limit then v_items - v_limit else v_items end,
    'hasMore', jsonb_array_length(v_items) > v_limit
  );
end;
$$;

-- The full detail of one entry, when it is in the scope: who acted and with which roles, who
-- received it and who referred them, the Airs report, award or code behind it, and every step of it.
create or replace function public.marketplace_activity_history_item(
  p_entry_id uuid,
  p_include_testnet boolean default false,
  p_enterprise_id uuid default null,
  p_project_id uuid default null
) returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_entry public.admin_audit_log;
  v_item jsonb;
  v_report public.airs_reports;
  v_grant public.honor_award_grants;
  v_code public.honor_award_claim_codes;
  v_recipe public.honor_award_recipes;
  v_recipe_id uuid;
  v_user_id text;
  v_referrer_id text;
  v_recipient jsonb;
  v_referred_by jsonb;
  v_has_account boolean := false;
  v_nights text;
  v_steps jsonb;
begin
  if not public.marketplace_history_scope_exists(p_include_testnet, p_enterprise_id, p_project_id) then
    return null;
  end if;

  select e.* into v_entry
  from public.marketplace_history_entries(p_include_testnet, p_enterprise_id, p_project_id) e
  where e.id = p_entry_id;
  if not found then
    return null;
  end if;

  v_item := public.marketplace_history_item(v_entry.id);

  if v_entry.target_type = 'airs_report' then
    select * into v_report from public.airs_reports where id = v_entry.target_id;
    v_user_id := v_report.recipient_user_id;
    select pm.honor_recipe_id into v_recipe_id
    from public.project_medals pm where pm.id = v_report.medal_id;
  elsif v_entry.target_type = 'honor_award_grant' then
    select * into v_grant from public.honor_award_grants where id = v_entry.target_id;
    v_user_id := v_grant.user_id;
    v_recipe_id := v_grant.recipe_id;
  elsif v_entry.target_type = 'honor_award_claim_code' then
    select * into v_code from public.honor_award_claim_codes where id = v_entry.target_id;
    v_recipe_id := v_code.recipe_id;
  end if;

  -- The desk records which award it gave; it is the most exact source.
  if coalesce(v_entry.after_state ->> 'recipeId', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_recipe_id := (v_entry.after_state ->> 'recipeId')::uuid;
  end if;
  if v_recipe_id is not null then
    select * into v_recipe from public.honor_award_recipes where id = v_recipe_id;
  end if;

  -- A claim code has no single recipient: the item holds a JSON null, which is not SQL null.
  v_recipient := nullif(v_item -> 'recipient', 'null'::jsonb);
  if v_user_id is not null then
    select true, u.referred_by_user_id into v_has_account, v_referrer_id
    from public.users u where u.id::text = v_user_id;
    v_has_account := coalesce(v_has_account, false);
    if v_referrer_id is not null then
      v_referred_by := public.marketplace_history_person(v_referrer_id, null, null);
    else
      select jsonb_build_object(
        'email', nullif(btrim(rf.referred_by_email), ''),
        'name', null,
        'username', nullif(btrim(rf.referred_by_username), '')
      ) into v_referred_by
      from public.referrals rf
      where rf.user_id = v_user_id
        and (nullif(btrim(rf.referred_by_email), '') is not null
          or nullif(btrim(rf.referred_by_username), '') is not null)
      order by rf.created_at desc
      limit 1;
    end if;
  end if;

  v_nights := v_entry.after_state ->> 'nights';

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'action', s.action,
      'occurredAt', s.occurred_at,
      'actor', public.marketplace_history_actor(s.actor_issuer, s.actor_subject, s.actor_roles),
      'reason', nullif(btrim(coalesce(
        s.after_state #>> '{decision,reason}',
        s.after_state ->> 'cancellationReason',
        s.after_state ->> 'reversalReason',
        s.metadata ->> 'reason'
      )), '')
    ) order by s.occurred_at, s.id
  ), '[]'::jsonb) into v_steps
  from public.admin_audit_log s
  where v_entry.target_id is not null
    and s.target_id = v_entry.target_id
    and s.result = 'allowed'
    and (s.action like 'airs\_report.%' or s.action like 'honor\_award.%')
    -- The desk writes its own entry next to the report one; the step is listed once.
    and s.action not in ('honor_award.sent', 'honor_award.airs_sent');

  return jsonb_build_object(
    'item', v_item,
    'recipient', case when v_recipient is null then null else v_recipient || jsonb_build_object(
      'hasAccount', v_has_account,
      'referredBy', v_referred_by
    ) end,
    'report', case when v_report.id is null then null else jsonb_build_object(
      'id', v_report.id,
      'status', v_report.status,
      'amount', v_report.amount,
      'concept', v_report.concept,
      'documentNumber', v_report.document_number,
      'submittedAt', v_report.submitted_at,
      'decisionKind', v_report.decision_kind,
      'decisionReason', v_report.decision_reason,
      'releasedAt', v_report.released_at
    ) end,
    'award', case when v_recipe.id is null then null else jsonb_build_object(
      'title', v_recipe.title,
      'eventName', v_recipe.event_name,
      'nights', case when coalesce(v_nights, '') ~ '^[0-9]{1,6}$' then v_nights::integer end
    ) end,
    'grant', case when v_grant.id is null then null else jsonb_build_object(
      'status', v_grant.status,
      'source', v_grant.source,
      'reference', v_grant.reference,
      'note', v_grant.note,
      'awardedAt', v_grant.awarded_at,
      'claimedAt', v_grant.claimed_at,
      'revokedAt', v_grant.revoked_at
    ) end,
    'code', case when v_code.id is null then null else jsonb_build_object(
      'hint', v_code.code_hint,
      'label', v_code.label,
      'maxRedemptions', v_code.max_redemptions,
      'redemptionCount', v_code.redemption_count,
      'expiresAt', v_code.expires_at,
      'revokedAt', v_code.revoked_at,
      'createdByEmail', v_code.created_by_email,
      'redemptions', coalesce((
        select jsonb_agg(jsonb_build_object(
          'redeemedAt', x.redeemed_at,
          'person', public.marketplace_history_person(x.user_id, null, null)
        ) order by x.redeemed_at desc)
        from (
          select rd.redeemed_at, rd.user_id
          from public.honor_award_claim_redemptions rd
          where rd.code_id = v_code.id
          order by rd.redeemed_at desc
          limit 50
        ) x
      ), '[]'::jsonb)
    ) end,
    'steps', v_steps
  );
end;
$$;

revoke all on function public.marketplace_history_kind(text, boolean)
  from public, anon, authenticated;
revoke all on function public.marketplace_history_person(text, text, text)
  from public, anon, authenticated;
revoke all on function public.marketplace_history_actor(text, text, text[])
  from public, anon, authenticated;
revoke all on function public.marketplace_history_entries(boolean, uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.marketplace_history_scope_exists(boolean, uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.marketplace_history_item(uuid)
  from public, anon, authenticated;
revoke all on function public.marketplace_activity_history(boolean, uuid, uuid, integer, integer)
  from public, anon, authenticated;
revoke all on function public.marketplace_activity_history_item(uuid, boolean, uuid, uuid)
  from public, anon, authenticated;

grant execute on function public.marketplace_history_kind(text, boolean) to service_role;
grant execute on function public.marketplace_history_person(text, text, text) to service_role;
grant execute on function public.marketplace_history_actor(text, text, text[]) to service_role;
grant execute on function public.marketplace_history_entries(boolean, uuid, uuid) to service_role;
grant execute on function public.marketplace_history_scope_exists(boolean, uuid, uuid)
  to service_role;
grant execute on function public.marketplace_history_item(uuid) to service_role;
grant execute on function public.marketplace_activity_history(boolean, uuid, uuid, integer, integer)
  to service_role;
grant execute on function public.marketplace_activity_history_item(uuid, boolean, uuid, uuid)
  to service_role;
