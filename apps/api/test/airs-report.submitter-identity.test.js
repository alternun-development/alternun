const assert = require('node:assert/strict');
const test = require('node:test');

const { AirsReportRepository } = require('../src/modules/marketplace/airs-report.repository.ts');

function fakeClient(row) {
  const calls = [];
  const query = {
    select: () => query,
    or: (filter) => (calls.push(['or', filter]), query),
    eq: (...args) => (calls.push(['eq', ...args]), query),
    limit: () => query,
    maybeSingle: async () => ({ data: row, error: null }),
  };
  return { calls, client: { from: () => query } };
}

const ISSUER = 'https://sso.example.test/application/o/alternun-admin/';
const AUTHENTIK_UUID = 'c0ffee00-0000-4000-8000-000000000002';

test('the submitter email is found by issuer and subject or by the Authentik UUID', async () => {
  const { client, calls } = fakeClient({ email: ' Ada@Example.test ' });
  const repository = new AirsReportRepository(client);

  assert.equal(await repository.findSubmitterEmail(ISSUER, AUTHENTIK_UUID), 'Ada@Example.test');
  assert.deepEqual(calls, [
    [
      'or',
      `and(iss.eq."${ISSUER}",sub.eq."${AUTHENTIK_UUID}"),raw_claims->>uuid.eq."${AUTHENTIK_UUID}"`,
    ],
    ['eq', 'email_verified', true],
  ]);
});

test('an identity that cannot be a filter value is never queried', async () => {
  const { client, calls } = fakeClient({ email: 'ada@example.test' });
  const repository = new AirsReportRepository(client);

  assert.equal(await repository.findSubmitterEmail(ISSUER, 'x"),sub.neq.('), null);
  assert.deepEqual(calls, []);
});

test('the submitter profile gives the email and the Authentik username', async () => {
  const { client, calls } = fakeClient({
    email: ' Ada@Example.test ',
    name: 'Ada Lovelace',
    raw_claims: { uuid: AUTHENTIK_UUID, username: 'ada.admin' },
  });
  const repository = new AirsReportRepository(client);

  assert.deepEqual(await repository.findSubmitterProfile(ISSUER, AUTHENTIK_UUID), {
    email: 'Ada@Example.test',
    username: 'ada.admin',
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'or');
});

test('the submitter username falls back to preferred_username, then the account name', async () => {
  const preferred = new AirsReportRepository(
    fakeClient({ email: 'a@example.test', name: 'Ada', raw_claims: { preferred_username: 'ada_p' } })
      .client
  );
  assert.equal((await preferred.findSubmitterProfile(ISSUER, 'admin-1')).username, 'ada_p');

  const named = new AirsReportRepository(
    fakeClient({ email: 'a@example.test', name: 'Ada', raw_claims: {} }).client
  );
  assert.equal((await named.findSubmitterProfile(ISSUER, 'admin-1')).username, 'Ada');

  const none = new AirsReportRepository(fakeClient(null).client);
  assert.equal(await none.findSubmitterProfile(ISSUER, 'admin-1'), null);
});

test('a profile lookup with an unsafe identity is never queried', async () => {
  const { client, calls } = fakeClient({ email: 'ada@example.test' });
  const repository = new AirsReportRepository(client);

  assert.equal(await repository.findSubmitterProfile(ISSUER, 'x"),sub.neq.('), null);
  assert.deepEqual(calls, []);
});
