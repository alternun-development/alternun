#!/usr/bin/env node
/**
 * Computes the blurhash of marketplace images that were uploaded before the app computed it on
 * upload (migration 20261202_0003_media_blurhash.sql), so they load with a blurred preview too.
 *
 * It reads active project_media logo/cover/gallery_image rows and enterprise logo, banner and
 * gallery photos that have no blurhash, downloads each public image, computes its blurhash the
 * same way the app does (a 32px copy over white, 4×3 components) and saves it. Rows that changed
 * meanwhile (another image, or a blurhash already set) are left alone.
 *
 * Usage:
 *   DATABASE_URL=postgres://... node scripts/backfill-media-blurhash.mjs --dry-run   # print only
 *   DATABASE_URL=postgres://... node scripts/backfill-media-blurhash.mjs             # write
 *   node scripts/backfill-media-blurhash.mjs --file ./photo.jpg                      # one local file
 *
 * Options: --dry-run (print the updates, write nothing), --limit N (at most N images),
 * --file PATH (print the blurhash of a local image; no database).
 * Run it against testnet first, then production, after the migration is applied.
 */
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

// The script lives at the repo root, which has no dependencies of its own: it borrows blurhash
// and sharp from the mobile app and pg from the API.
const mobileRequire = createRequire(new URL('../apps/mobile/package.json', import.meta.url));
const apiRequire = createRequire(new URL('../apps/api/package.json', import.meta.url));

/** Same size and components as apps/mobile/utils/imageBlurhash.ts. */
const SAMPLE_SIZE = 32;
const COMPONENTS = [4, 3];
const MAX_DOWNLOAD_BYTES = 15 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 20_000;
const IMAGE_KINDS = ['logo', 'cover', 'gallery_image'];

/** Blurhash of an encoded image (jpeg, png, webp...): a 32px copy over white, 4×3 components. */
export async function blurhashFromImage(buffer) {
  const sharp = mobileRequire('sharp');
  const { encode } = mobileRequire('blurhash');
  const { data, info } = await sharp(buffer)
    .rotate()
    .flatten({ background: '#ffffff' })
    .resize(SAMPLE_SIZE, SAMPLE_SIZE, { fit: 'inside' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return encode(new Uint8ClampedArray(data), info.width, info.height, ...COMPONENTS);
}

/** Downloads a public https image, refusing other schemes and anything too large. */
export async function downloadImage(url, fetcher = fetch) {
  if (new URL(url).protocol !== 'https:') throw new Error('not an https URL');
  const response = await fetcher(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`download failed with ${response.status}`);
  const length = Number(response.headers?.get?.('content-length') ?? 0);
  if (length > MAX_DOWNLOAD_BYTES) throw new Error('image too large');
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > MAX_DOWNLOAD_BYTES) throw new Error('image too large');
  return buffer;
}

/** Every image without a blurhash: { table, id, column, url, index? }. */
export async function findMissing(client) {
  const targets = [];
  const media = await client.query(
    `select id, url from public.project_media
      where blurhash is null and is_active and kind = any($1::text[])
      order by created_at, id`,
    [IMAGE_KINDS]
  );
  for (const row of media.rows)
    targets.push({ table: 'project_media', id: row.id, column: 'blurhash', url: row.url });

  const enterprises = await client.query(
    `select id, logo_url, logo_blurhash, banner_url, banner_blurhash, gallery
       from public.enterprises order by sort_order, id`
  );
  for (const row of enterprises.rows) {
    if (row.logo_url && !row.logo_blurhash)
      targets.push({
        table: 'enterprises',
        id: row.id,
        column: 'logo_blurhash',
        url: row.logo_url,
      });
    if (row.banner_url && !row.banner_blurhash)
      targets.push({
        table: 'enterprises',
        id: row.id,
        column: 'banner_blurhash',
        url: row.banner_url,
      });
    (Array.isArray(row.gallery) ? row.gallery : []).forEach((photo, index) => {
      if (photo && typeof photo.url === 'string' && !photo.blurhash)
        targets.push({
          table: 'enterprises',
          id: row.id,
          column: 'gallery',
          index,
          url: photo.url,
        });
    });
  }
  return targets;
}

/** The guarded UPDATE for one image: it only applies while the row still shows that image. */
export function updateStatement(target, blurhash) {
  if (target.table === 'project_media')
    return {
      text: 'update public.project_media set blurhash = $1 where id = $2 and url = $3 and blurhash is null',
      values: [blurhash, target.id, target.url],
    };
  if (target.column === 'gallery')
    return {
      text: `update public.enterprises
                set gallery = jsonb_set(gallery, array[$3::text, 'blurhash'], to_jsonb($1::text))
              where id = $2 and gallery -> ($3::int) ->> 'url' = $4
                and gallery -> ($3::int) ->> 'blurhash' is null`,
      values: [blurhash, target.id, String(target.index), target.url],
    };
  const urlColumn = target.column === 'logo_blurhash' ? 'logo_url' : 'banner_url';
  return {
    text: `update public.enterprises set ${target.column} = $1
            where id = $2 and ${urlColumn} = $3 and ${target.column} is null`,
    values: [blurhash, target.id, target.url],
  };
}

/**
 * Computes and saves (or, with dryRun, only prints) the blurhash of every image missing one. One
 * image that cannot be downloaded or decoded is reported and skipped.
 */
export async function backfill({
  client,
  dryRun = false,
  limit = Infinity,
  fetchImage = downloadImage,
  log = console.log,
}) {
  const targets = (await findMissing(client)).slice(0, limit);
  const summary = { found: targets.length, updated: 0, failed: 0 };
  for (const target of targets) {
    const where = `${target.table} ${target.id} ${target.column}${
      target.index === undefined ? '' : `[${target.index}]`
    }`;
    let blurhash;
    try {
      blurhash = await blurhashFromImage(await fetchImage(target.url));
    } catch (error) {
      summary.failed += 1;
      log(`skip   ${where} ${target.url}: ${error instanceof Error ? error.message : error}`);
      continue;
    }
    if (dryRun) {
      log(`would  ${where} = ${blurhash}  (${target.url})`);
      continue;
    }
    const statement = updateStatement(target, blurhash);
    const result = await client.query(statement.text, statement.values);
    if (result.rowCount) summary.updated += 1;
    log(`${result.rowCount ? 'saved ' : 'changed'} ${where} = ${blurhash}`);
  }
  log(
    `${summary.found} image(s) without a blurhash, ${summary.updated} saved, ${summary.failed} skipped` +
      (dryRun ? ' (dry run: nothing written)' : '')
  );
  return summary;
}

export function parseArgs(argv) {
  const options = { dryRun: false, limit: Infinity, file: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--limit') options.limit = Number(argv[(i += 1)]);
    else if (arg === '--file') options.file = argv[(i += 1)];
    else throw new Error(`Unknown option: ${arg}`);
  }
  if (!(options.limit > 0)) throw new Error('--limit needs a positive number');
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.file) {
    console.log(await blurhashFromImage(await readFile(options.file)));
    return;
  }
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error('Set DATABASE_URL (or pass --file PATH).');
  const { Client } = apiRequire('pg');
  const client = new Client({
    connectionString: databaseUrl,
    ssl: databaseUrl.includes('supabase') ? { rejectUnauthorized: false } : false,
  });
  await client.connect();
  try {
    await backfill({ client, dryRun: options.dryRun, limit: options.limit });
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
