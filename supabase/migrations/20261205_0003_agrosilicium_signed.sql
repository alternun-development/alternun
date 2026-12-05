-- Agrosilicium is already live as an Airs partner, so it is no longer "in conversation": its
-- profile stops showing the in-progress badge (a signed partnership needs no qualifier).
--
-- Only moves it while it is still in conversation, so a status the team changed afterwards from
-- the admin is left as it is, and running this again changes nothing.

update public.enterprises
   set partnership_status = 'signed',
       updated_by_issuer = 'system',
       updated_by_subject = 'migration-20261205-0003'
 where slug = 'agrosilicium'
   and partnership_status = 'in_conversation';
