const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const migration = fs.readFileSync(
  path.resolve(__dirname, '../../../supabase/migrations/20261202_0003_media_blurhash.sql'),
  'utf8'
);

test('media blurhash migration is schema only', () => {
  assert.doesNotMatch(migration, /insert into|update public\./i);
});

test('blurhash columns are nullable and length checked', () => {
  assert.match(
    migration,
    /alter table public\.project_media\s+add column if not exists blurhash text;/
  );
  assert.match(migration, /add column if not exists logo_blurhash text/);
  assert.match(migration, /add column if not exists banner_blurhash text/);
  assert.doesNotMatch(migration, /blurhash text not null/);
  for (const column of ['blurhash', 'logo_blurhash', 'banner_blurhash'])
    assert.match(
      migration,
      new RegExp(`${column} is null or char_length\\(${column}\\) between 6 and 100`)
    );
  assert.match(migration, /notify pgrst, 'reload schema'/);
});
