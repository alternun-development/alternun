-- Viajero del Gaira (Hoteles Taybo): 1 Airs per night instead of 5.
-- The four hotel medals were inserted by SQL in testnet and production on 2026-12-02
-- (created_by_subject = 'honor-awards-taybo'). The award's Airs are the only source of what a
-- night gives: the card shows them and the ally desk sends nights x airs_amount.
-- Only rows still at 5 change, so running it again, or in a database without them, does nothing.

update public.honor_award_recipes
   set airs_amount = 1,
       updated_at = timezone('utc', now())
 where created_by_subject = 'honor-awards-taybo'
   and airs_amount = 5;
