const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { MarketplaceApiError } = require('../src/modules/marketplace/marketplace.errors.ts');
const {
  ProjectClientService,
  groupEnterpriseClients,
} = require('../src/modules/marketplace/project-client.service.ts');

const GROUP = '70000000-0000-4000-8000-000000000001';
const KAI = '70000000-0000-4000-8000-000000000002';

function row(overrides = {}) {
  return {
    enterpriseId: GROUP,
    enterpriseName: 'Hoteles Taybo',
    email: 'ada@example.com',
    name: 'Ada',
    hasAccount: true,
    firstSource: 'desk',
    lastSource: 'desk',
    firstSeenAt: '2026-11-01T10:00:00.000Z',
    lastSeenAt: '2026-11-01T10:00:00.000Z',
    interactions: 1,
    ...overrides,
  };
}

test('a guest of the group and of one of its hotels is listed once, with both venues', () => {
  const clients = groupEnterpriseClients([
    row({
      enterpriseId: KAI,
      enterpriseName: 'Hotel Taybo Kai',
      firstSource: 'code',
      lastSource: 'desk',
      firstSeenAt: '2026-11-20T10:00:00.000Z',
      lastSeenAt: '2026-11-28T10:00:00.000Z',
      interactions: 2,
    }),
    row({
      email: 'bo@example.com',
      name: null,
      hasAccount: false,
      lastSeenAt: '2026-11-25T10:00:00.000Z',
    }),
    row({ firstSource: 'manual', lastSource: 'manual' }),
  ]);
  assert.deepEqual(
    clients.map((client) => client.email),
    ['ada@example.com', 'bo@example.com']
  );
  const [ada, bo] = clients;
  assert.deepEqual(
    ada.venues.map((venue) => venue.name),
    ['Hotel Taybo Kai', 'Hoteles Taybo']
  );
  // Ways they became a client, in the order they happened.
  assert.deepEqual(ada.sources, ['manual', 'code', 'desk']);
  assert.equal(ada.firstSeenAt, '2026-11-01T10:00:00.000Z');
  assert.equal(ada.lastSeenAt, '2026-11-28T10:00:00.000Z');
  assert.equal(ada.interactions, 3);
  assert.equal(bo.hasAccount, false);
  assert.equal(bo.name, null);
});

test('the client list needs permission to read clients', async () => {
  const calls = [];
  const repository = {
    listEnterpriseClients: async (enterpriseId) => {
      calls.push(enterpriseId);
      return [row()];
    },
  };
  const service = new ProjectClientService(repository, {}, {}, {}, {}, {});
  const reader = { iss: 'i', aud: 'a', sub: 's', roles: ['partner_operator'], organizationIds: [] };
  const result = await service.listEnterpriseClients(reader, GROUP);
  assert.equal(result.clients.length, 1);
  assert.deepEqual(calls, [GROUP]);

  const nobody = { ...reader, roles: [] };
  await assert.rejects(
    service.listEnterpriseClients(nobody, GROUP),
    (error) => error instanceof MarketplaceApiError && error.code === 'ENTERPRISE_SCOPE_DENIED'
  );
  assert.equal(calls.length, 1);
});

test('the enterprise clients migration keeps the table private and Alternun staff out', () => {
  const sql = fs.readFileSync(
    path.join(__dirname, '../../../supabase/migrations/20261202_0004_enterprise_clients.sql'),
    'utf8'
  );
  assert.ok(
    sql.includes('constraint enterprise_clients_enterprise_email_uq unique (enterprise_id, email)')
  );
  assert.ok(sql.includes('alter table public.enterprise_clients enable row level security'));
  assert.ok(
    sql.includes('revoke all on table public.enterprise_clients from public, anon, authenticated')
  );
  for (const fn of [
    'marketplace_record_enterprise_client(uuid, text, text, text, text, uuid, timestamptz)',
    'marketplace_record_project_client(uuid, text, text, text, text, text, timestamptz)',
    'marketplace_list_enterprise_clients(uuid)',
  ]) {
    assert.ok(sql.includes(`revoke all on function public.${fn}`), fn);
    assert.ok(sql.includes(`grant execute on function public.${fn}`), fn);
  }
  // Global admins, platform domains and domain memberships never make anyone a client.
  assert.ok(sql.includes('from public.platform_admins pa'));
  assert.ok(sql.includes('from public.platform_admin_domains d'));
  assert.ok(sql.includes("not like 'domain:%'"));
  for (const trigger of [
    'enterprise_clients_from_participant',
    'enterprise_clients_from_invitation',
    'enterprise_clients_from_redemption',
  ]) {
    assert.ok(sql.includes(`create trigger ${trigger}`), trigger);
  }
});
