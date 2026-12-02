-- Clients of each enterprise: the people an enterprise served, many to many (a person can be a
-- client of several enterprises, and of a hotel and its group). A person becomes a client when:
--   * desk:   the ally desk gives them one of the enterprise's medals (recorded by the API);
--   * code:   they redeem a claim code of one of the enterprise's medals (trigger below);
--   * manual: a member of the enterprise's team adds or invites them as a client of a project
--             the enterprise is linked to (trigger below). Alternun staff (global admins and
--             platform domains) never count here; the medal counts for its enterprise whoever
--             gave it.
-- Sub-brands keep their own rows; the group's view lists its sub-brands' clients too.

create table if not exists public.enterprise_clients (
  id uuid primary key default gen_random_uuid(),
  enterprise_id uuid not null references public.enterprises(id) on delete cascade,
  email text not null,
  user_id text references public.users(id) on delete set null,
  name text,
  first_source text not null,
  last_source text not null,
  first_project_id uuid references public.projects(id) on delete set null,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  interactions integer not null default 1,
  constraint enterprise_clients_email_chk check (email = lower(btrim(email)) and email <> ''),
  constraint enterprise_clients_source_chk check (
    first_source in ('desk', 'code', 'manual') and last_source in ('desk', 'code', 'manual')
  ),
  constraint enterprise_clients_interactions_chk check (interactions > 0),
  constraint enterprise_clients_enterprise_email_uq unique (enterprise_id, email)
);

create index if not exists enterprise_clients_user_idx on public.enterprise_clients (user_id);
create index if not exists enterprise_clients_recent_idx
  on public.enterprise_clients (enterprise_id, last_seen_at desc);

alter table public.enterprise_clients enable row level security;
revoke all on table public.enterprise_clients from public, anon, authenticated;
grant all on table public.enterprise_clients to service_role;

comment on table public.enterprise_clients is
  'People an enterprise served (desk medals, its claim codes, clients added by its team). One row per enterprise and email.';

-- Records one interaction of a person with an enterprise (first and last time, how, how many).
create or replace function public.marketplace_record_enterprise_client(
  p_enterprise_id uuid,
  p_email text,
  p_user_id text,
  p_name text,
  p_source text,
  p_project_id uuid,
  p_at timestamptz default now()
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if p_enterprise_id is null or v_email = '' then
    return;
  end if;
  insert into public.enterprise_clients as c (
    enterprise_id, email, user_id, name, first_source, last_source, first_project_id,
    first_seen_at, last_seen_at
  ) values (
    p_enterprise_id, v_email, p_user_id, nullif(btrim(coalesce(p_name, '')), ''), p_source,
    p_source, p_project_id, coalesce(p_at, now()), coalesce(p_at, now())
  )
  on conflict (enterprise_id, email) do update set
    user_id = coalesce(excluded.user_id, c.user_id),
    name = coalesce(c.name, excluded.name),
    first_source = case when excluded.first_seen_at < c.first_seen_at
      then excluded.first_source else c.first_source end,
    first_project_id = case when excluded.first_seen_at < c.first_seen_at
      then excluded.first_project_id else c.first_project_id end,
    last_source = case when excluded.last_seen_at >= c.last_seen_at
      then excluded.last_source else c.last_source end,
    first_seen_at = least(c.first_seen_at, excluded.first_seen_at),
    last_seen_at = greatest(c.last_seen_at, excluded.last_seen_at),
    interactions = c.interactions + 1;
end;
$$;

revoke all on function public.marketplace_record_enterprise_client(uuid, text, text, text, text, uuid, timestamptz)
  from public, anon, authenticated;
grant execute on function public.marketplace_record_enterprise_client(uuid, text, text, text, text, uuid, timestamptz)
  to service_role;

-- A client added or invited to a project by someone on an enterprise's team counts for the
-- enterprises (or their sub-brands) of that person's team that are linked to the project.
-- Domain memberships (alternun.io) and Alternun global admins never count.
create or replace function public.marketplace_record_project_client(
  p_project_id uuid,
  p_email text,
  p_user_id text,
  p_name text,
  p_actor_issuer text,
  p_actor_subject text,
  p_at timestamptz default now()
) returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_email text;
  v_enterprise_id uuid;
  v_count integer := 0;
begin
  if p_project_id is null or p_actor_subject is null then
    return 0;
  end if;

  select lower(u.email) into v_actor_email
  from public.users u
  where (p_actor_subject like 'airs-user:%' and u.id = substring(p_actor_subject from 11))
     or u.sub = p_actor_subject
  limit 1;

  if v_actor_email is not null and (
    exists (select 1 from public.platform_admins pa
            where pa.is_active and lower(pa.email) = v_actor_email)
    or exists (select 1 from public.platform_admin_domains d
               where d.is_active and v_actor_email like '%@' || lower(d.domain))
  ) then
    return 0;
  end if;

  for v_enterprise_id in
    select distinct m.enterprise_id
    from public.project_memberships m
    join public.enterprises e on e.id = m.enterprise_id
    join public.enterprise_projects ep
      on ep.project_id = p_project_id
     and (ep.enterprise_id = m.enterprise_id or ep.enterprise_id = e.parent_enterprise_id)
    where m.scope_type = 'enterprise'
      and m.member_issuer = p_actor_issuer
      and m.member_subject = p_actor_subject
      and coalesce(m.granted_by_subject, '') not like 'domain:%'
      and m.created_at <= coalesce(p_at, now())
      and (m.status = 'active' or m.revoked_at > coalesce(p_at, now()))
  loop
    perform public.marketplace_record_enterprise_client(
      v_enterprise_id, p_email, p_user_id, p_name, 'manual', p_project_id, p_at
    );
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.marketplace_record_project_client(uuid, text, text, text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.marketplace_record_project_client(uuid, text, text, text, text, text, timestamptz)
  to service_role;

create or replace function public.enterprise_clients_from_participant()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.marketplace_record_project_client(
    new.project_id,
    (select u.email from public.users u where u.id = new.user_id),
    new.user_id,
    (select u.name from public.users u where u.id = new.user_id),
    new.added_by_issuer,
    new.added_by_subject,
    new.added_at
  );
  return new;
end;
$$;

drop trigger if exists enterprise_clients_from_participant on public.project_participants;
create trigger enterprise_clients_from_participant
  after insert on public.project_participants
  for each row execute function public.enterprise_clients_from_participant();

create or replace function public.enterprise_clients_from_invitation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.marketplace_record_project_client(
    new.project_id, new.email, null, new.name, new.invited_by_issuer, new.invited_by_subject,
    new.invited_at
  );
  return new;
end;
$$;

drop trigger if exists enterprise_clients_from_invitation on public.project_client_invitations;
create trigger enterprise_clients_from_invitation
  after insert on public.project_client_invitations
  for each row execute function public.enterprise_clients_from_invitation();

-- A redeemed claim code: the client of the enterprise behind the medal.
create or replace function public.enterprise_clients_from_redemption()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.marketplace_record_enterprise_client(
    coalesce(h.partner_enterprise_id, c.enterprise_id), u.email, u.id, u.name, 'code',
    h.project_id, new.redeemed_at
  )
  from public.honor_award_claim_codes c
  join public.honor_award_recipes h on h.id = c.recipe_id
  join public.users u on u.id = new.user_id
  where c.id = new.code_id;
  return new;
end;
$$;

drop trigger if exists enterprise_clients_from_redemption on public.honor_award_claim_redemptions;
create trigger enterprise_clients_from_redemption
  after insert on public.honor_award_claim_redemptions
  for each row execute function public.enterprise_clients_from_redemption();

revoke all on function public.enterprise_clients_from_participant() from public, anon, authenticated;
revoke all on function public.enterprise_clients_from_invitation() from public, anon, authenticated;
revoke all on function public.enterprise_clients_from_redemption() from public, anon, authenticated;

-- The clients of an enterprise and of its sub-brands, with the name and account of each person.
create or replace function public.marketplace_list_enterprise_clients(p_enterprise_id uuid)
returns table (
  enterprise_id uuid,
  enterprise_name text,
  email text,
  name text,
  has_account boolean,
  first_source text,
  last_source text,
  first_project_id uuid,
  first_seen_at timestamptz,
  last_seen_at timestamptz,
  interactions integer
)
language sql
stable
security definer
set search_path = public
as $$
  select c.enterprise_id, e.display_name, c.email,
         coalesce(nullif(btrim(u.name), ''), c.name), u.id is not null,
         c.first_source, c.last_source, c.first_project_id, c.first_seen_at, c.last_seen_at,
         c.interactions
  from public.enterprise_clients c
  join public.enterprises e on e.id = c.enterprise_id
  left join lateral (
    select x.id, x.name from public.users x
    where x.id = c.user_id or lower(x.email) = c.email
    order by (x.id = c.user_id) desc
    limit 1
  ) u on true
  where c.enterprise_id = p_enterprise_id or e.parent_enterprise_id = p_enterprise_id
  order by c.last_seen_at desc;
$$;

revoke all on function public.marketplace_list_enterprise_clients(uuid) from public, anon, authenticated;
grant execute on function public.marketplace_list_enterprise_clients(uuid) to service_role;

-- Backfill from what already happened, oldest first.
do $$
declare
  r record;
begin
  for r in
    select * from (
      -- Ally desk, medals with Airs (an Airs report per stay).
      select coalesce(h.partner_enterprise_id, a.enterprise_id) as enterprise_id,
             ar.recipient_email as email, ar.recipient_user_id as user_id,
             ar.recipient_name as name, 'desk'::text as source, h.project_id, a.occurred_at as at
      from public.admin_audit_log a
      join public.airs_reports ar on ar.id = a.target_id
      join public.honor_award_recipes h on h.id::text = a.after_state->>'recipeId'
      where a.action = 'honor_award.sent' and a.result = 'allowed'
      union all
      -- Ally desk, medals without Airs (the grant is given right away).
      select coalesce(h.partner_enterprise_id, a.enterprise_id), u.email, u.id, u.name, 'desk',
             h.project_id, a.occurred_at
      from public.admin_audit_log a
      join public.honor_award_grants g on g.id = a.target_id
      join public.honor_award_recipes h on h.id = g.recipe_id
      join public.users u on u.id = g.user_id
      where a.action = 'honor_award.granted' and a.result = 'allowed'
        and a.enterprise_id is not null and g.recipient_type = 'user'
      union all
      -- Claim codes.
      select coalesce(h.partner_enterprise_id, cc.enterprise_id), u.email, u.id, u.name, 'code',
             h.project_id, cr.redeemed_at
      from public.honor_award_claim_redemptions cr
      join public.honor_award_claim_codes cc on cc.id = cr.code_id
      join public.honor_award_recipes h on h.id = cc.recipe_id
      join public.users u on u.id = cr.user_id
    ) events
    order by at
  loop
    perform public.marketplace_record_enterprise_client(
      r.enterprise_id, r.email, r.user_id, r.name, r.source, r.project_id, r.at
    );
  end loop;

  for r in
    select p.project_id, u.email, u.id as user_id, u.name, p.added_by_issuer as issuer,
           p.added_by_subject as subject, p.added_at as at
    from public.project_participants p
    join public.users u on u.id = p.user_id
    union all
    select i.project_id, i.email, i.accepted_user_id, i.name, i.invited_by_issuer,
           i.invited_by_subject, i.invited_at
    from public.project_client_invitations i
    order by at
  loop
    perform public.marketplace_record_project_client(
      r.project_id, r.email, r.user_id, r.name, r.issuer, r.subject, r.at
    );
  end loop;
end;
$$;
