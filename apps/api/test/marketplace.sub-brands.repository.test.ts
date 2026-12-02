/* eslint-disable */
import assert = require('node:assert/strict');
import { test } from 'node:test';
import { MarketplaceApiError } from '../src/modules/marketplace/marketplace.errors';
import {
  MarketplaceAdminRepository,
  MarketplacePublicRepository,
} from '../src/modules/marketplace/marketplace.repository';

type Call = { table: string; method: string; args: unknown[] };

// A chainable stand-in for the Supabase query builder that records every call.
function fakeClient(result: { data: unknown; error: unknown }) {
  const calls: Call[] = [];
  const client = {
    from(table: string) {
      const query: Record<string, unknown> = {};
      for (const method of ['select', 'eq', 'in', 'order', 'limit', 'update', 'insert'])
        query[method] = (...args: unknown[]) => {
          calls.push({ table, method, args });
          return query;
        };
      query.maybeSingle = async () => result;
      query.single = async () => result;
      query.then = (resolve: (value: unknown) => unknown) => resolve(result);
      return query;
    },
  };
  return { client: client as never, calls };
}

const actor = { issuer: 'issuer', subject: 'subject', roles: ['internal_admin'] };

test('enterprises carry their parent and the admin writes it as parent_enterprise_id', async () => {
  const { client, calls } = fakeClient({
    data: { id: 'brand-1', slug: 'villa-roca', parent_enterprise_id: 'parent-1' },
    error: null,
  });
  const repository = new MarketplaceAdminRepository(client);
  const updated = await repository.updateEnterprise(
    'brand-1',
    { parentEnterpriseId: 'parent-1' },
    actor
  );
  assert.equal(updated.parentEnterpriseId, 'parent-1');
  const update = calls.find((call) => call.method === 'update');
  assert.equal((update?.args[0] as Record<string, unknown>).parent_enterprise_id, 'parent-1');

  const main = await new MarketplaceAdminRepository(
    fakeClient({ data: { id: 'parent-1' }, error: null }).client
  ).findEnterprise('parent-1');
  assert.equal(main?.parentEnterpriseId, null);
});

test('hierarchy errors from the database become ENTERPRISE_PARENT_INVALID', async () => {
  for (const message of [
    'ENTERPRISE_PARENT_INVALID: a sub-brand cannot have sub-brands',
    'new row for relation "enterprises" violates check constraint "enterprises_parent_not_self_chk"',
    'insert or update on table "enterprises" violates foreign key constraint "enterprises_parent_enterprise_id_fkey"',
  ]) {
    const { client } = fakeClient({ data: null, error: { code: '23514', message } });
    await assert.rejects(
      new MarketplaceAdminRepository(client).updateEnterprise(
        'e1',
        { parentEnterpriseId: 'x' },
        actor
      ),
      (error: unknown) =>
        error instanceof MarketplaceApiError &&
        error.code === 'ENTERPRISE_PARENT_INVALID' &&
        error.getStatus() === 422
    );
  }
});

test('hasSubBrands looks for any enterprise whose parent is this one', async () => {
  const { client, calls } = fakeClient({ data: [{ id: 'brand-1' }], error: null });
  assert.equal(await new MarketplaceAdminRepository(client).hasSubBrands('parent-1'), true);
  assert.deepEqual(calls.find((call) => call.method === 'eq')?.args, [
    'parent_enterprise_id',
    'parent-1',
  ]);
  const empty = fakeClient({ data: [], error: null }).client;
  assert.equal(await new MarketplaceAdminRepository(empty).hasSubBrands('parent-1'), false);
});

test('the public repository reads sub-brands and the active medals for people they back', async () => {
  const brands = fakeClient({
    data: [{ id: 'brand-1', slug: 'villa-roca', parent_enterprise_id: 'parent-1' }],
    error: null,
  });
  const listed = await new MarketplacePublicRepository(brands.client).listSubBrands('parent-1');
  assert.deepEqual(
    listed.map((item) => [item.slug, item.parentEnterpriseId]),
    [['villa-roca', 'parent-1']]
  );
  assert.deepEqual(
    brands.calls.filter((call) => call.method === 'order').map((call) => call.args[0]),
    ['sort_order', 'display_name']
  );

  const medals = fakeClient({
    data: [
      {
        id: 'm1',
        partner_enterprise_id: 'brand-1',
        kind: 'trophy',
        tier: 'unknown',
        title: 'Estadía',
        event_name: null,
        airs_amount: 3,
        badge_image_url: 'https://cdn.example/m.png',
        art_preset: 'coast',
      },
    ],
    error: null,
  });
  const repository = new MarketplacePublicRepository(medals.client);
  assert.deepEqual(await repository.listActiveHonorMedals(['brand-1']), [
    {
      partnerEnterpriseId: 'brand-1',
      medal: {
        id: 'm1',
        kind: 'trophy',
        tier: 'generic',
        title: 'Estadía',
        eventName: null,
        airsAmount: 3,
        badgeImageUrl: 'https://cdn.example/m.png',
        artPreset: 'coast',
      },
    },
  ]);
  assert.deepEqual(
    medals.calls
      .filter((call) => call.method === 'eq' || call.method === 'in')
      .map((call) => call.args),
    [
      ['audience', 'user'],
      ['is_active', true],
      ['partner_enterprise_id', ['brand-1']],
    ]
  );
  assert.deepEqual(await repository.listActiveHonorMedals([]), []);
});
