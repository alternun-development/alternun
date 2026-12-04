-- The ally desk gives a medal per product: each product can say which honor award it gives.
-- The Airs per night are the award's own (honor_award_recipes.airs_amount), so the card the
-- person sees and what the desk sends come from one place. The Airs min/max range stays as the
-- public text of the product.

alter table public.enterprise_products
  add column if not exists honor_recipe_id uuid
    references public.honor_award_recipes(id) on delete set null;

create index if not exists enterprise_products_honor_recipe_idx
  on public.enterprise_products (honor_recipe_id)
  where honor_recipe_id is not null;

notify pgrst, 'reload schema';
