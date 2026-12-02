import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  backfill,
  blurhashFromImage,
  downloadImage,
  findMissing,
  parseArgs,
  updateStatement,
} from './backfill-media-blurhash.mjs';

const script = fileURLToPath(new URL('./backfill-media-blurhash.mjs', import.meta.url));
const mobileRequire = createRequire(new URL('../apps/mobile/package.json', import.meta.url));
const sharp = mobileRequire('sharp');
const { decode, isBlurhashValid } = mobileRequire('blurhash');

let dir;
let samplePath;
let sample;

// A 64×48 PNG sample image: red on the left, blue on the right.
before(async () => {
  const width = 64;
  const height = 48;
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 3;
      pixels[i] = x < width / 2 ? 230 : 20;
      pixels[i + 2] = x < width / 2 ? 20 : 230;
    }
  sample = await sharp(pixels, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer();
  dir = mkdtempSync(join(tmpdir(), 'blurhash-backfill-'));
  samplePath = join(dir, 'sample.png');
  writeFileSync(samplePath, sample);
});

after(() => rmSync(dir, { recursive: true, force: true }));

/** A pg-like client over fixed rows that records every statement it runs. */
function fakeClient() {
  const statements = [];
  return {
    statements,
    async query(text, values = []) {
      statements.push({ text, values });
      if (/from public\.project_media/.test(text))
        return {
          rows: [
            { id: 'm1', url: 'https://cdn.test/cover.png' },
            { id: 'm2', url: 'https://cdn.test/broken.png' },
          ],
        };
      if (/from public\.enterprises/.test(text))
        return {
          rows: [
            {
              id: 'e1',
              logo_url: 'https://cdn.test/logo.png',
              logo_blurhash: null,
              banner_url: 'https://cdn.test/banner.png',
              banner_blurhash: 'LEHV6nWB2yk8pyo0adR*.7kCMdnj',
              gallery: [
                { url: 'https://cdn.test/g0.png', altText: 'A', blurhash: 'LKO2?U%2Tw=w' },
                { url: 'https://cdn.test/g1.png', altText: 'B' },
              ],
            },
          ],
        };
      return { rowCount: 1, rows: [] };
    },
  };
}

const localImages = async (url) => {
  if (url.includes('broken')) throw new Error('download failed with 404');
  return sample;
};

test('the blurhash of a local sample image is valid and keeps its colors', async () => {
  const hash = await blurhashFromImage(sample);
  assert.equal(isBlurhashValid(hash).result, true);
  assert.ok(hash.length >= 6 && hash.length <= 100);
  const pixels = decode(hash, 4, 1);
  // Left of the preview is red, right is blue.
  assert.ok(pixels[0] > pixels[2]);
  assert.ok(pixels[14] > pixels[12]);
});

test('--dry-run --file prints the blurhash of a local image without a database', async () => {
  const output = execFileSync(process.execPath, [script, '--dry-run', '--file', samplePath], {
    encoding: 'utf8',
    env: { ...process.env, DATABASE_URL: '' },
  }).trim();
  assert.equal(output, await blurhashFromImage(sample));
});

test('without a database URL or file it refuses to run', () => {
  assert.throws(
    () =>
      execFileSync(process.execPath, [script, '--dry-run'], {
        encoding: 'utf8',
        stdio: 'pipe',
        env: { ...process.env, DATABASE_URL: '' },
      }),
    (error) => /Set DATABASE_URL/.test(String(error.stderr))
  );
});

test('it finds project media and enterprise images that have no blurhash', async () => {
  const targets = await findMissing(fakeClient());
  assert.deepEqual(targets, [
    { table: 'project_media', id: 'm1', column: 'blurhash', url: 'https://cdn.test/cover.png' },
    { table: 'project_media', id: 'm2', column: 'blurhash', url: 'https://cdn.test/broken.png' },
    { table: 'enterprises', id: 'e1', column: 'logo_blurhash', url: 'https://cdn.test/logo.png' },
    { table: 'enterprises', id: 'e1', column: 'gallery', index: 1, url: 'https://cdn.test/g1.png' },
  ]);
});

test('a dry run prints the updates and writes nothing', async () => {
  const client = fakeClient();
  const lines = [];
  const summary = await backfill({
    client,
    dryRun: true,
    fetchImage: localImages,
    log: (line) => lines.push(line),
  });
  assert.deepEqual(summary, { found: 4, updated: 0, failed: 1 });
  assert.equal(client.statements.filter(({ text }) => /^\s*update/i.test(text)).length, 0);
  assert.equal(lines.filter((line) => line.startsWith('would')).length, 3);
  assert.match(
    lines.find((line) => line.startsWith('skip')),
    /m2 .*404/
  );
  assert.match(lines.at(-1), /dry run: nothing written/);
});

test('a real run saves each blurhash with a guard on the image it was computed from', async () => {
  const client = fakeClient();
  const summary = await backfill({ client, fetchImage: localImages, limit: 4, log: () => {} });
  assert.deepEqual(summary, { found: 4, updated: 3, failed: 1 });
  const hash = await blurhashFromImage(sample);
  const updates = client.statements.filter(({ text }) => /^\s*update/i.test(text));
  assert.deepEqual(
    updates.map(({ values }) => values),
    [
      [hash, 'm1', 'https://cdn.test/cover.png'],
      [hash, 'e1', 'https://cdn.test/logo.png'],
      [hash, 'e1', '1', 'https://cdn.test/g1.png'],
    ]
  );
  assert.match(updates[0].text, /where id = \$2 and url = \$3 and blurhash is null/);
  assert.match(updates[1].text, /set logo_blurhash = \$1\s+where id = \$2 and logo_url = \$3/);
  assert.match(updates[2].text, /jsonb_set\(gallery, array\[\$3::text, 'blurhash'\]/);
  assert.match(
    updateStatement({ table: 'enterprises', id: 'e1', column: 'banner_blurhash', url: 'x' }, hash)
      .text,
    /set banner_blurhash = \$1\s+where id = \$2 and banner_url = \$3/
  );
});

test('downloads are https only and size limited; options are validated', async () => {
  await assert.rejects(downloadImage('http://cdn.test/a.png'), /not an https URL/);
  const big = {
    ok: true,
    headers: new Headers({ 'content-length': String(20 * 1024 * 1024) }),
    arrayBuffer: async () => new ArrayBuffer(0),
  };
  await assert.rejects(
    downloadImage('https://cdn.test/a.png', async () => big),
    /too large/
  );
  await assert.rejects(
    downloadImage('https://cdn.test/a.png', async () => ({ ok: false, status: 404 })),
    /404/
  );
  const ok = { ok: true, headers: new Headers(), arrayBuffer: async () => sample.buffer.slice(0) };
  assert.ok((await downloadImage('https://cdn.test/a.png', async () => ok)).length > 0);
  assert.deepEqual(parseArgs(['--dry-run', '--limit', '5']), {
    dryRun: true,
    limit: 5,
    file: null,
  });
  assert.throws(() => parseArgs(['--limit', '0']), /positive/);
  assert.throws(() => parseArgs(['--write-everything']), /Unknown option/);
});
