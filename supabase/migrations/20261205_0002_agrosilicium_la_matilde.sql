-- Agrosilicium (applied from Explorar) joins as an enterprise linked to the Reforestación La Matilde
-- project, and both go live in production.
--
-- La Matilde only existed on testnet (flagged testnet_only), so production gets the project here,
-- owned by Alternun like the other projects; where it already exists (testnet) it is just unflagged.
-- Public pages only carry what the team already wrote; the contact stays team-only. Rows that
-- already exist are left as they are, so running this again changes nothing.

do $$
declare
  v_actor_issuer constant text := 'system';
  v_actor_subject constant text := 'migration-20261205-0002';
  v_owner_id uuid;
  v_project_id uuid;
  v_enterprise_id uuid;
begin
  select id into v_owner_id from public.enterprises where slug = 'alternun';
  if v_owner_id is null then
    raise exception 'ALTERNUN_ENTERPRISE_NOT_FOUND';
  end if;

  insert into public.projects (
    slug, status, category_code, country_code, time_zone, default_locale, content,
    alternate_name, partnership_status, location_details, internal_contacts, pending_items,
    internal_notes, first_published_at, published_at, sort_order, testnet_only,
    created_by_issuer, created_by_subject, updated_by_issuer, updated_by_subject
  )
  values (
    'reforestacion-la-matilde', 'published', 'conservation', 'CO', 'America/Bogota', 'es',
    '{
      "es": {
        "title": "Reforestación La Matilde",
        "location": "Pueblorrico, Antioquia",
        "theme": "Restauración de bosque",
        "description": "Restauración de bosque en una antigua finca ganadera con núcleos de abundancia: pequeñas islas de árboles nativos que aceleran la regeneración del bosque a su alrededor.",
        "waysToContribute": ["Conoce el proyecto", "Suma Airs con los aliados del proyecto"]
      }
    }'::jsonb,
    'Granja La Matilde', 'structuring',
    '{"municipality": "Pueblorrico", "department": "Antioquia"}'::jsonb,
    '[]'::jsonb,
    array['Logo, 2 o 3 fotos autorizadas de la granja, contacto'],
    'Es Pueblorrico (Antioquia), no Pueblo Rico (Risaralda).',
    now(), now(),
    (select coalesce(max(sort_order) + 1, 0) from public.projects),
    false,
    v_actor_issuer, v_actor_subject, v_actor_issuer, v_actor_subject
  )
  on conflict (slug) do nothing;

  update public.projects
     set testnet_only = false,
         updated_by_issuer = v_actor_issuer,
         updated_by_subject = v_actor_subject
   where slug = 'reforestacion-la-matilde'
     and testnet_only;

  select id into v_project_id from public.projects where slug = 'reforestacion-la-matilde';

  insert into public.enterprise_projects (
    enterprise_id, project_id, relation, is_primary, created_by_issuer, created_by_subject
  )
  values (v_owner_id, v_project_id, 'owner', true, v_actor_issuer, v_actor_subject)
  on conflict (enterprise_id, project_id) do nothing;

  insert into public.enterprises (
    slug, display_name, kind, sector, description, partnership_status, location, public_contact,
    website_url, internal_contacts, pending_items, status, country_code, sort_order, testnet_only,
    created_by_issuer, created_by_subject, updated_by_issuer, updated_by_subject
  )
  values (
    'agrosilicium', 'Agrosilicium', 'company', 'Agropecuario',
    'Empresa agropecuaria de Sabaneta, Antioquia. Su enmienda fertilizante más vendida, Sulfamenores, se elabora con silicato de magnesio extraído de su propia mina. Con Airs, su apoyo llega a La Matilde, el proyecto de restauración de bosque que acompaña.',
    'in_conversation',
    '{"municipality": "Sabaneta", "department": "Antioquia"}'::jsonb,
    '{"web": "https://agrosilicium.com/"}'::jsonb,
    'https://agrosilicium.com/',
    '[{"name": "Willy Jiménez", "role": "Director de Sostenibilidad", "email": "willy.jimenez@agrosilicium.com"}]'::jsonb,
    array['Logo y fotos autorizadas', 'Airs por producto por definir'],
    'active', 'CO',
    (select coalesce(max(sort_order) + 1, 0) from public.enterprises),
    false,
    v_actor_issuer, v_actor_subject, v_actor_issuer, v_actor_subject
  )
  on conflict (slug) do nothing;

  update public.enterprises
     set testnet_only = false,
         updated_by_issuer = v_actor_issuer,
         updated_by_subject = v_actor_subject
   where slug = 'agrosilicium'
     and testnet_only;

  select id into v_enterprise_id from public.enterprises where slug = 'agrosilicium';

  insert into public.enterprise_products (
    enterprise_id, name, description, sort_order,
    created_by_issuer, created_by_subject, updated_by_issuer, updated_by_subject
  )
  select v_enterprise_id,
         'Sulfamenores',
         'La enmienda fertilizante más vendida de Agrosilicium. Se elabora con silicato de magnesio extraído de su propia mina, pulverizado y mezclado con otras materias primas. Mejora las condiciones del suelo y aporta nutrientes a cultivos como café, papa, pastos de forraje y hortalizas. Se presenta en sacos y en big bags.',
         0,
         v_actor_issuer, v_actor_subject, v_actor_issuer, v_actor_subject
   where not exists (
     select 1 from public.enterprise_products
      where enterprise_id = v_enterprise_id and name = 'Sulfamenores'
   );

  insert into public.enterprise_projects (
    enterprise_id, project_id, relation, is_primary, created_by_issuer, created_by_subject
  )
  values (v_enterprise_id, v_project_id, 'sponsor', false, v_actor_issuer, v_actor_subject)
  on conflict (enterprise_id, project_id) do nothing;
end
$$;
