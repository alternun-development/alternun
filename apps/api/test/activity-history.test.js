const assert = require('node:assert/strict');
const test = require('node:test');

const {
  ActivityHistoryService,
  mapActivityHistoryDetail,
} = require('../src/modules/marketplace/activity-history.service.ts');

const TAYBO = 'e0000000-0000-4000-8000-000000000001';
const GAIRA = 'f0000000-0000-4000-8000-000000000001';
const ENTRY = 'd0000000-0000-4000-8000-000000000001';

const OPERATOR = {
  iss: 'https://sso.test',
  aud: 'admin',
  sub: 'airs-user:u-1',
  roles: ['partner_operator'],
};

function repository(overrides = {}) {
  const calls = { list: [], item: [] };
  return {
    calls,
    async list(includeTestnet, scope, limit, offset) {
      calls.list.push({ includeTestnet, scope, limit, offset });
      return { items: [], hasMore: false };
    },
    async item(entryId, includeTestnet, scope) {
      calls.item.push({ entryId, includeTestnet, scope });
      return null;
    },
    ...overrides,
  };
}

function rawItem(overrides = {}) {
  return {
    id: ENTRY,
    kind: 'honor_award_sent',
    occurredAt: '2026-12-05T16:34:41Z',
    actor: {
      name: 'Ada Admin',
      email: 'admin@alternun.co',
      username: 'ada',
      roles: ['internal_admin', 7],
      system: false,
    },
    recipient: { name: 'Gus Guest', email: 'guest@x.co', username: 'gus' },
    amount: '100',
    status: 'released',
    title: 'Noche de oro',
    enterpriseName: 'Hoteles Taybo',
    projectName: 'Hotel Uno',
    ...overrides,
  };
}

test('the history lists the newest entries with who sent them, a page at a time', async () => {
  const repo = repository({
    async list(includeTestnet, scope, limit, offset) {
      repo.calls.list.push({ includeTestnet, scope, limit, offset });
      return {
        items: [
          rawItem(),
          rawItem({ id: 'x', kind: 'something_new', recipient: null, amount: null }),
        ],
        hasMore: true,
      };
    },
  });
  const service = new ActivityHistoryService(repo);
  const page = await service.list(OPERATOR, { enterpriseId: TAYBO }, '30', '2', {
    APP_STAGE: 'production',
  });
  assert.deepEqual(repo.calls.list[0], {
    includeTestnet: false,
    scope: { enterpriseId: TAYBO },
    limit: 2,
    offset: 30,
  });
  assert.equal(page.hasMore, true);
  assert.equal(page.nextOffset, 32);
  assert.deepEqual(page.items[0].actor, {
    name: 'Ada Admin',
    email: 'admin@alternun.co',
    username: 'ada',
    roles: ['internal_admin'],
    system: false,
  });
  assert.equal(page.items[0].amount, 100);
  assert.deepEqual(page.items[0].recipient, {
    name: 'Gus Guest',
    email: 'guest@x.co',
    username: 'gus',
  });
  // A kind this app does not know falls back to the generic one instead of breaking the list.
  assert.equal(page.items[1].kind, 'airs_sent');
  assert.equal(page.items[1].recipient, null);
  assert.equal(page.items[1].amount, null);
});

test('the history starts on the first page and keeps the page size in range', async () => {
  const repo = repository();
  const service = new ActivityHistoryService(repo);
  await service.list(OPERATOR, { projectId: GAIRA }, undefined, undefined, {});
  await service.list(OPERATOR, { projectId: GAIRA }, '-5', '9999', {});
  await service.list(OPERATOR, { projectId: GAIRA }, 'abc', '0', {});
  assert.deepEqual(
    repo.calls.list.map(({ limit, offset }) => [limit, offset]),
    [
      [30, 0],
      [100, 0],
      [30, 0],
    ]
  );
  assert.deepEqual(repo.calls.list[0].scope, { projectId: GAIRA });
  // Outside production the testnet-only enterprises and projects are listed too.
  assert.equal(repo.calls.list[0].includeTestnet, true);
});

test('only the admins of the enterprise or project read its history', async () => {
  const repo = repository();
  const service = new ActivityHistoryService(repo);
  const helper = { ...OPERATOR, roles: ['sub_admin'] };
  await assert.rejects(service.list(helper, { enterpriseId: TAYBO }), {
    code: 'ENTERPRISE_SCOPE_DENIED',
  });
  await assert.rejects(
    service.list({ ...OPERATOR, roles: ['project_moderator'] }, { projectId: GAIRA }),
    {
      code: 'PROJECT_SCOPE_DENIED',
    }
  );
  await assert.rejects(service.detail(helper, { enterpriseId: TAYBO }, ENTRY), {
    code: 'ENTERPRISE_SCOPE_DENIED',
  });
  assert.equal(repo.calls.list.length + repo.calls.item.length, 0);
});

test('an enterprise or project that is not visible is not found', async () => {
  const service = new ActivityHistoryService(repository({ list: async () => null }));
  await assert.rejects(service.list(OPERATOR, { enterpriseId: TAYBO }), {
    code: 'ENTERPRISE_NOT_FOUND',
  });
  await assert.rejects(service.list(OPERATOR, { projectId: GAIRA }), { code: 'PROJECT_NOT_FOUND' });
});

test('an entry outside the scope is not found', async () => {
  const repo = repository();
  const service = new ActivityHistoryService(repo);
  await assert.rejects(
    service.detail(OPERATOR, { projectId: GAIRA }, ENTRY, { APP_STAGE: 'production' }),
    {
      code: 'ACTIVITY_HISTORY_ENTRY_NOT_FOUND',
    }
  );
  assert.deepEqual(repo.calls.item[0], {
    entryId: ENTRY,
    includeTestnet: false,
    scope: { projectId: GAIRA },
  });
});

test('the detail tells who sent, who received and who referred them', async () => {
  const service = new ActivityHistoryService(
    repository({
      item: async () => ({
        item: rawItem(),
        recipient: {
          name: 'Gus Guest',
          email: 'guest@x.co',
          username: 'gus',
          hasAccount: true,
          referredBy: { name: 'Rita Referrer', email: 'ref@x.co', username: 'rita' },
        },
        report: {
          id: 'r-1',
          status: 'released',
          amount: 100,
          concept: 'Noche de oro - 2 noches',
          documentNumber: 'GALARDON-1',
          submittedAt: '2026-12-05T16:34:41Z',
          decisionKind: 'auto',
          decisionReason: null,
          releasedAt: '2026-12-05T16:40:00Z',
        },
        award: { title: 'Noche de oro', eventName: 'Gala', nights: 2 },
        grant: null,
        code: null,
        steps: [
          {
            action: 'airs_report.submitted',
            occurredAt: '2026-12-05T16:34:41Z',
            actor: { email: 'admin@alternun.co', roles: ['internal_admin'], system: false },
            reason: null,
          },
          {
            action: 'airs_report.approved',
            occurredAt: '2026-12-05T16:37:41Z',
            actor: { roles: [], system: true },
            reason: ' ',
          },
        ],
      }),
    })
  );
  const detail = await service.detail(OPERATOR, { enterpriseId: TAYBO }, ENTRY);
  assert.equal(detail.item.actor.username, 'ada');
  assert.deepEqual(detail.recipient.referredBy, {
    name: 'Rita Referrer',
    email: 'ref@x.co',
    username: 'rita',
  });
  assert.equal(detail.recipient.hasAccount, true);
  assert.equal(detail.report.concept, 'Noche de oro - 2 noches');
  assert.equal(detail.report.releasedAt, '2026-12-05T16:40:00Z');
  assert.deepEqual(detail.award, { title: 'Noche de oro', eventName: 'Gala', nights: 2 });
  assert.equal(detail.grant, null);
  assert.equal(detail.code, null);
  assert.equal(detail.steps[0].actor.email, 'admin@alternun.co');
  assert.equal(detail.steps[1].actor.system, true);
  assert.equal(detail.steps[1].reason, null);
});

test('the detail of a grant and of a claim code carries what each one has', () => {
  const grant = mapActivityHistoryDetail({
    item: rawItem({ kind: 'honor_award_granted' }),
    recipient: { email: 'guest@x.co' },
    grant: {
      status: 'claimed',
      source: 'manual',
      reference: 'RES-2041',
      note: 'por buen servicio',
      awardedAt: 'a',
      claimedAt: 'b',
      revokedAt: null,
    },
  });
  assert.equal(grant.recipient.hasAccount, false);
  assert.equal(grant.recipient.referredBy, null);
  assert.deepEqual(grant.grant, {
    status: 'claimed',
    source: 'manual',
    reference: 'RES-2041',
    note: 'por buen servicio',
    awardedAt: 'a',
    claimedAt: 'b',
    revokedAt: null,
  });
  assert.deepEqual(grant.steps, []);

  const code = mapActivityHistoryDetail({
    item: rawItem({ kind: 'code_created', recipient: null }),
    code: {
      hint: 'AB12',
      label: 'Evento',
      maxRedemptions: 5,
      redemptionCount: 1,
      expiresAt: 'x',
      revokedAt: null,
      createdByEmail: 'admin@alternun.co',
      redemptions: [{ redeemedAt: 'y', person: { email: 'guest@x.co', username: 'gus' } }, null],
    },
  });
  assert.equal(code.recipient, null);
  // A claim code has no recipient even when the database hands back a JSON null merged into an array.
  assert.equal(
    mapActivityHistoryDetail({ item: rawItem({ kind: 'code_created' }), recipient: [null, {}] })
      .recipient,
    null
  );
  assert.equal(code.code.hint, 'AB12');
  assert.deepEqual(code.code.redemptions, [
    { redeemedAt: 'y', person: { email: 'guest@x.co', name: null, username: 'gus' } },
  ]);
});
