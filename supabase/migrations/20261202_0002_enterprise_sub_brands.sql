-- Enterprise sub-brands: a main ally (for example a hotel group) groups brands (its hotels), each
-- a full enterprise with its own public page, branding and honor awards.
--
-- * enterprises.parent_enterprise_id points a sub-brand to its main enterprise. The hierarchy is
--   one level deep: a main enterprise never has a parent, and an enterprise that has sub-brands
--   cannot become one. A main enterprise cannot be deleted while it has sub-brands.
-- * The public API lists only main enterprises in the directory; sub-brands show inside their
--   parent's page and are hidden whenever they or their parent are hidden.
-- * The main enterprise's ally desk also gives the honor awards of its sub-brands, so its claim
--   codes may hand them out: honor_award_redeem_code (latest definition in
--   20261119_0002_honor_award_claim_codes.sql) is redefined with only that check widened.
--
-- Schema only: the rows of each brand are created later from the admin console.

begin;

alter table public.enterprises
  add column parent_enterprise_id uuid references public.enterprises(id) on delete restrict,
  add constraint enterprises_parent_not_self_chk check (
    parent_enterprise_id is null or parent_enterprise_id <> id
  );

comment on column public.enterprises.parent_enterprise_id is
  'Main enterprise of this sub-brand, or null for a main enterprise. One level deep: a main '
  'enterprise has no parent. Sub-brands show inside the public page of their parent.';

create index enterprises_parent_enterprise_idx
  on public.enterprises (parent_enterprise_id, sort_order, display_name)
  where parent_enterprise_id is not null;

-- Keeps the hierarchy one level deep. The parent row is locked (for share) and the row being
-- changed is locked by its own write, so two concurrent changes cannot build a second level.
create or replace function public.enterprises_check_parent()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
declare
  v_grandparent_id uuid;
begin
  if new.parent_enterprise_id is null then
    return new;
  end if;

  select parent.parent_enterprise_id into v_grandparent_id
  from public.enterprises parent
  where parent.id = new.parent_enterprise_id
  for share;

  if v_grandparent_id is not null then
    raise exception 'ENTERPRISE_PARENT_INVALID: a sub-brand cannot have sub-brands'
      using errcode = '23514';
  end if;

  if exists (
    select 1 from public.enterprises child where child.parent_enterprise_id = new.id
  ) then
    raise exception 'ENTERPRISE_PARENT_INVALID: an enterprise with sub-brands cannot be one'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.enterprises_check_parent() from public, anon, authenticated;

create trigger enterprises_check_parent
before insert or update of parent_enterprise_id on public.enterprises
for each row execute function public.enterprises_check_parent();

-- Same as in 20261119_0002_honor_award_claim_codes.sql except the recipe check: the award may be
-- backed by the code's enterprise or by one of its sub-brands.
create or replace function public.honor_award_redeem_code(
  p_user_id text,
  p_code_hash text,
  p_request_id text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id text := btrim(coalesce(p_user_id, ''));
  v_user public.users;
  v_code public.honor_award_claim_codes;
  v_recipe public.honor_award_recipes;
  v_now timestamptz := timezone('utc', now());
  v_failed integer;
  v_reason text;
  v_medal_id uuid;
  v_submit jsonb;
  v_report_id uuid;
  v_report_status text;
  v_grant_id uuid;
begin
  if v_user_id = ''
    or coalesce(p_code_hash, '') !~ '^[0-9a-f]{64}$'
    or nullif(btrim(coalesce(p_request_id, '')), '') is null
  then
    return jsonb_build_object('ok', false, 'reasonCode', 'HONOR_CODE_INVALID');
  end if;

  -- One attempt at a time per person, so the attempt limit cannot be raced.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('honor-code-user:' || v_user_id, 0)
  );

  select count(*) into v_failed
  from public.honor_award_claim_attempts attempt
  where attempt.user_id = v_user_id
    and not attempt.succeeded
    and attempt.attempted_at > v_now - interval '15 minutes';
  if v_failed >= 5 then
    insert into public.honor_award_claim_attempts (user_id, succeeded, reason_code)
    values (v_user_id, false, 'HONOR_CODE_RATE_LIMITED');
    return jsonb_build_object('ok', false, 'reasonCode', 'HONOR_CODE_RATE_LIMITED');
  end if;

  select * into v_user from public.users where id = v_user_id;
  if v_user.id is null
    or nullif(btrim(coalesce(v_user.email, '')), '') is null
    or not coalesce(v_user.email_verified, false)
  then
    v_reason := 'HONOR_CODE_ACCOUNT_UNVERIFIED';
  end if;

  if v_reason is null then
    select * into v_code
    from public.honor_award_claim_codes code
    where code.code_hash = p_code_hash
    for update;

    if v_code.id is null then
      v_reason := 'HONOR_CODE_INVALID';
    elsif v_code.revoked_at is not null then
      v_reason := 'HONOR_CODE_REVOKED';
    elsif v_now < v_code.starts_at then
      v_reason := 'HONOR_CODE_NOT_STARTED';
    elsif v_now >= v_code.expires_at then
      v_reason := 'HONOR_CODE_EXPIRED';
    elsif exists (
      select 1 from public.honor_award_claim_redemptions redemption
      where redemption.code_id = v_code.id and redemption.user_id = v_user_id
    ) then
      v_reason := 'HONOR_CODE_ALREADY_REDEEMED';
    elsif v_code.redemption_count >= v_code.max_redemptions then
      v_reason := 'HONOR_CODE_EXHAUSTED';
    end if;
  end if;

  if v_reason is null then
    select * into v_recipe from public.honor_award_recipes where id = v_code.recipe_id;
    if v_recipe.id is null
      or not v_recipe.is_active
      or v_recipe.audience <> 'user'
      or v_recipe.partner_enterprise_id is null
      or (
        v_recipe.partner_enterprise_id <> v_code.enterprise_id
        -- A main enterprise also hands out the awards of its sub-brands.
        and not exists (
          select 1 from public.enterprises brand
          where brand.id = v_recipe.partner_enterprise_id
            and brand.parent_enterprise_id = v_code.enterprise_id
        )
      )
    then
      v_reason := 'HONOR_AWARD_NOT_CLAIMABLE';
    -- The creator must still hold their access: a global admin still on the active list,
    -- or a partner_operator / sub_admin still an active member of the ally.
    elsif v_code.created_by_roles && array['platform_owner', 'internal_admin'] then
      if not exists (
        select 1 from public.platform_admins admin
        where admin.email = v_code.created_by_email
          and admin.is_active
          and admin.role = any(v_code.created_by_roles)
      ) then
        v_reason := 'HONOR_CODE_ISSUER_INACTIVE';
      end if;
    elsif not public.marketplace_actor_has_scope(
      v_code.created_by_issuer, v_code.created_by_subject, v_code.created_by_roles,
      v_code.enterprise_id, null, array['partner_operator', 'sub_admin']
    ) then
      v_reason := 'HONOR_CODE_ISSUER_INACTIVE';
    end if;
  end if;

  if v_reason is null and v_recipe.airs_amount > 0 then
    select medal.id into v_medal_id
    from public.project_medals medal
    where medal.honor_recipe_id = v_recipe.id
      and medal.project_id = v_recipe.project_id
      and medal.is_active
    order by medal.created_at
    limit 1;
    if v_medal_id is null then
      v_reason := 'HONOR_AWARD_AIRS_NOT_CONFIGURED';
    end if;
  end if;

  if v_reason is null and v_recipe.airs_amount > 0 then
    v_submit := public.marketplace_submit_airs_report(
      v_recipe.project_id,
      v_user.email,
      v_user.name,
      v_recipe.airs_amount,
      'Galardón ' || v_recipe.title
        || coalesce(' · ' || v_recipe.event_name, '')
        || ' (código de reclamo)',
      v_medal_id,
      'GALARDON-' || upper(left(replace(v_code.id::text, '-', ''), 8)),
      null,
      v_code.created_by_issuer,
      v_code.created_by_subject,
      v_code.created_by_roles,
      v_code.created_by_email,
      true,
      'honor-code:' || v_code.id || ':' || v_user_id
    );
    if not coalesce((v_submit ->> 'ok')::boolean, false) then
      v_reason := coalesce(v_submit ->> 'reasonCode', 'HONOR_AWARD_NOT_CLAIMABLE');
    else
      v_report_id := (v_submit -> 'report' ->> 'id')::uuid;
      v_report_status := v_submit -> 'report' ->> 'status';
      -- Released right away: the medal trigger already created the honor award to claim.
      select award.id into v_grant_id
      from public.honor_award_grants award
      join public.user_medals medal on medal.id = award.user_medal_id
      where medal.report_id = v_report_id;
    end if;
  elsif v_reason is null then
    -- An award without Airs is given directly, once per person.
    begin
      insert into public.honor_award_grants (
        recipe_id, recipient_type, user_id, source, note, awarded_by_issuer, awarded_by_subject
      )
      values (
        v_recipe.id, 'user', v_user_id, 'manual',
        'Código de reclamo ' || v_code.code_hint,
        v_code.created_by_issuer, v_code.created_by_subject
      )
      returning id into v_grant_id;
    exception when unique_violation then
      v_reason := 'HONOR_CODE_ALREADY_REDEEMED';
    end;
  end if;

  if v_reason is not null then
    insert into public.honor_award_claim_attempts (user_id, succeeded, reason_code)
    values (v_user_id, false, v_reason);
    return jsonb_build_object('ok', false, 'reasonCode', v_reason);
  end if;

  update public.honor_award_claim_codes
  set redemption_count = redemption_count + 1
  where id = v_code.id;

  insert into public.honor_award_claim_redemptions (code_id, user_id, report_id, grant_id)
  values (v_code.id, v_user_id, v_report_id, v_grant_id);

  insert into public.honor_award_claim_attempts (user_id, succeeded, reason_code)
  values (v_user_id, true, null);

  return jsonb_build_object(
    'ok', true,
    'codeId', v_code.id,
    'recipeId', v_recipe.id,
    'enterpriseId', v_code.enterprise_id,
    'airsAmount', v_recipe.airs_amount,
    'reportId', v_report_id,
    'reportStatus', v_report_status,
    'grantId', v_grant_id
  );
end;
$$;

revoke all on function public.honor_award_redeem_code(text, text, text)
  from public, anon, authenticated;
grant execute on function public.honor_award_redeem_code(text, text, text) to service_role;

notify pgrst, 'reload schema';

commit;
