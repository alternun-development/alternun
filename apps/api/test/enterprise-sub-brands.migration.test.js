const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const migrationsDir = path.resolve(__dirname, '../../../supabase/migrations');
const migration = fs.readFileSync(
  path.join(migrationsDir, '20261202_0002_enterprise_sub_brands.sql'),
  'utf8'
);

function redeemFunction(sql) {
  const start = sql.indexOf('create or replace function public.honor_award_redeem_code');
  const end = sql.indexOf('grant execute on function public.honor_award_redeem_code', start);
  assert.ok(start >= 0 && end > start, 'honor_award_redeem_code is defined');
  return sql.slice(start, end);
}

test('sub-brands migration is schema only: no brand data reaches production', () => {
  assert.doesNotMatch(migration, /insert into public\.enterprises/i);
  assert.doesNotMatch(migration, /update public\.enterprises/i);
  assert.match(migration, /^begin;$/m);
  assert.match(migration, /^commit;$/m);
});

test('a sub-brand points to an existing main enterprise, never to itself', () => {
  assert.match(
    migration,
    /add column parent_enterprise_id uuid references public\.enterprises\(id\) on delete restrict/
  );
  assert.match(migration, /parent_enterprise_id is null or parent_enterprise_id <> id/);
  assert.match(migration, /comment on column public\.enterprises\.parent_enterprise_id is/);
  assert.match(migration, /create index enterprises_parent_enterprise_idx/);
});

test('the hierarchy stays one level deep, also under concurrent changes', () => {
  const trigger = migration.match(
    /create or replace function public\.enterprises_check_parent\(\)[\s\S]+?\$\$;/
  )?.[0];
  assert.ok(trigger, 'trigger function is defined');
  // A parent cannot have a parent, and an enterprise with sub-brands cannot get one.
  assert.match(trigger, /where parent\.id = new\.parent_enterprise_id\s+for share;/);
  assert.match(
    trigger,
    /if v_grandparent_id is not null then\s+raise exception 'ENTERPRISE_PARENT_INVALID/
  );
  assert.match(trigger, /child\.parent_enterprise_id = new\.id/);
  assert.match(
    migration,
    /create trigger enterprises_check_parent\s+before insert or update of parent_enterprise_id on public\.enterprises\s+for each row execute function public\.enterprises_check_parent\(\);/
  );
});

test('claim codes of a main enterprise also hand out the awards of its sub-brands', () => {
  const current = redeemFunction(migration);
  assert.match(current, /v_recipe\.partner_enterprise_id is null/);
  assert.match(
    current,
    /brand\.id = v_recipe\.partner_enterprise_id\s+and brand\.parent_enterprise_id = v_code\.enterprise_id/
  );
  assert.doesNotMatch(current, /partner_enterprise_id is distinct from v_code\.enterprise_id/);
  // The creator's access is still checked against the code's (main) enterprise.
  assert.match(current, /v_code\.enterprise_id, null, array\['partner_operator', 'sub_admin'\]/);
  assert.match(
    migration,
    /revoke all on function public\.honor_award_redeem_code\(text, text, text\)\s+from public, anon, authenticated;/
  );
});

test('the redefined redeem function only widens the recipe check', () => {
  const normalize = (sql) =>
    redeemFunction(sql)
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('--'));
  const previous = normalize(
    fs.readFileSync(path.join(migrationsDir, '20261119_0002_honor_award_claim_codes.sql'), 'utf8')
  );
  const current = normalize(migration);
  const removed = previous.filter((line) => !current.includes(line));
  assert.deepEqual(removed, [
    'or v_recipe.partner_enterprise_id is distinct from v_code.enterprise_id',
  ]);
  const added = current.filter((line) => !previous.includes(line));
  assert.deepEqual(added, [
    'or v_recipe.partner_enterprise_id is null',
    'or (',
    'v_recipe.partner_enterprise_id <> v_code.enterprise_id',
    'and not exists (',
    'select 1 from public.enterprises brand',
    'where brand.id = v_recipe.partner_enterprise_id',
    'and brand.parent_enterprise_id = v_code.enterprise_id',
  ]);
});
