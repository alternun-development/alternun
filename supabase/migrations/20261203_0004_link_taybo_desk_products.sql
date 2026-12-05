-- Hoteles Taybo's desk gives by product: each hotel's "Noche de hospedaje" gives that hotel's
-- "Viajero del Gaira" medal, and each night its Airs (1, from the medal itself).
-- The main brand's existing product gets its medal; a sub-brand hotel with no product yet gets the
-- same night product with its own medal. Rows already linked and hotels that already have a
-- product are left as they are, so this does nothing where it already holds (e.g. testnet).

with taybo as (
  select id from public.enterprises where slug = 'hoteles-taybo'
  union
  select child.id
    from public.enterprises child
    join public.enterprises main on main.id = child.parent_enterprise_id
   where main.slug = 'hoteles-taybo'
)
update public.enterprise_products product
   set honor_recipe_id = recipe.id,
       updated_at = timezone('utc', now())
  from public.honor_award_recipes recipe
 where recipe.partner_enterprise_id = product.enterprise_id
   and recipe.created_by_subject = 'honor-awards-taybo'
   and product.enterprise_id in (select id from taybo)
   and product.name = 'Noche de hospedaje'
   and product.honor_recipe_id is null
   -- One medal per hotel: never guess between two.
   and not exists (
     select 1
       from public.honor_award_recipes other
      where other.partner_enterprise_id = recipe.partner_enterprise_id
        and other.created_by_subject = 'honor-awards-taybo'
        and other.id <> recipe.id
   );

insert into public.enterprise_products (
  enterprise_id, name, description, airs_min, airs_max, airs_note, sort_order, is_active,
  honor_recipe_id, created_by_issuer, created_by_subject, updated_by_issuer, updated_by_subject
)
select hotel.id,
       'Noche de hospedaje',
       'Noche en ' || hotel.display_name || '. Recepción entrega el galardón al check-out.',
       1, 1, 'por noche', 0, true,
       recipe.id, 'alternun', 'taybo-desk-products', 'alternun', 'taybo-desk-products'
  from public.enterprises main
  join public.enterprises hotel on hotel.parent_enterprise_id = main.id
  join public.honor_award_recipes recipe
    on recipe.partner_enterprise_id = hotel.id
   and recipe.created_by_subject = 'honor-awards-taybo'
 where main.slug = 'hoteles-taybo'
   and not exists (
     select 1 from public.enterprise_products product where product.enterprise_id = hotel.id
   )
   and not exists (
     select 1
       from public.honor_award_recipes other
      where other.partner_enterprise_id = hotel.id
        and other.created_by_subject = 'honor-awards-taybo'
        and other.id <> recipe.id
   );
