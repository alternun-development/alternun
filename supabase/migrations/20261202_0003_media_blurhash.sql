-- Per-image blurhash for the marketplace images, so the app shows a blurred preview of each image
-- while the full one loads. A blurhash is a short base83 text (about 20 to 30 characters) computed
-- from the image when it is uploaded, or by scripts/backfill-media-blurhash.mjs for older images.
-- Null means none yet: the app falls back to a neutral placeholder.
--
-- project_media.blurhash:     for logo, cover and gallery_image rows.
-- enterprises.logo_blurhash:  for logo_url.
-- enterprises.banner_blurhash: for banner_url.
-- enterprises.gallery items may carry an optional "blurhash" key next to url and altText:
--   [{ "url": "https://...", "altText": "...", "blurhash": "LEHV6nWB2yk8pyo0adR*.7kCMdnj" }]
--   That is jsonb, so it needs no schema change; the API validates the value.
-- Schema only: no data.

begin;

alter table public.project_media
  add column if not exists blurhash text;

alter table public.project_media
  add constraint project_media_blurhash_chk check (
    blurhash is null or char_length(blurhash) between 6 and 100
  );

alter table public.enterprises
  add column if not exists logo_blurhash text,
  add column if not exists banner_blurhash text;

alter table public.enterprises
  add constraint enterprises_logo_blurhash_chk check (
    logo_blurhash is null or char_length(logo_blurhash) between 6 and 100
  ),
  add constraint enterprises_banner_blurhash_chk check (
    banner_blurhash is null or char_length(banner_blurhash) between 6 and 100
  );

notify pgrst, 'reload schema';

commit;
