const assert = require('node:assert/strict');
const test = require('node:test');

const { ADMIN_ROLES, hasPermission } = require('../src/common/admin-auth/admin-auth.guard.ts');
const { MarketplaceApiError } = require('../src/modules/marketplace/marketplace.errors.ts');
const {
  ActivityReportService,
  activityReportPeriod,
  activityReportRecipients,
  mapActivityReport,
} = require('../src/modules/marketplace/activity-report.service.ts');
const {
  renderActivityReportEmail,
} = require('../src/modules/marketplace/activity-report-email.ts');

const PRINCIPAL = {
  iss: 'https://sso.test',
  aud: 'admin',
  sub: 'owner-1',
  roles: ['platform_owner'],
};

function raw(overrides = {}) {
  return {
    generatedAt: '2026-12-02T15:00:00Z',
    since: '2026-11-02T15:00:00Z',
    totals: {
      people: 1200,
      peopleRecent: 85,
      airsIssued: '45000',
      airsIssuedRecent: 3000,
      airsBySource: [{ source: 'referral_bonus', entries: 190, airs: 19000 }],
      airsReportsByStatus: [{ status: 'released', count: 13, airs: 6500 }],
      medalsAwarded: 40,
      medalsAwardedRecent: 12,
      honorsPending: 2,
      projectClients: 30,
      enterpriseClients: 25,
      invitationsPending: 4,
      codesCreated: 10,
      codesRedeemed: 6,
      comments: 9,
      projects: 5,
      projectsPublished: 4,
      enterprises: 3,
      subBrands: 4,
    },
    projects: [
      {
        id: 'p-1',
        slug: 'rio-gaira',
        title: 'Río <Gaira>',
        status: 'published',
        owner: 'Hoteles Taybo',
        allies: ['Swing Golf', 7],
        clients: 12,
        clientsRecent: 3,
        airsReleased: 5000,
        airsReleasedRecent: 0,
        medalsAwarded: 8,
        medalsAwardedRecent: 2,
        airsReportsPending: 1,
        invitationsPending: 2,
        commentsPending: 0,
      },
    ],
    enterprises: [
      {
        id: 'e-1',
        slug: 'taybo-kai',
        name: 'Hotel Taybo Kai',
        parent: 'Hoteles Taybo',
        clients: 7,
        clientsRecent: 7,
        honorsGiven: 7,
        honorsGivenRecent: 7,
        airsThroughHonors: 700,
        codesCreated: 3,
        codesRedeemed: 1,
        team: 2,
      },
    ],
    ...overrides,
  };
}

function repository(overrides = {}) {
  const calls = { report: [], audit: [] };
  return {
    calls,
    async report(since, includeTestnet) {
      calls.report.push({ since, includeTestnet });
      return raw();
    },
    async admins() {
      return [{ email: 'ana@alternun.io', role: 'platform_owner' }];
    },
    async auditSent(actor, metadata) {
      calls.audit.push({ actor, metadata });
    },
    ...overrides,
  };
}

test('only Alternun admins can see and send the activity report', () => {
  const allowed = ADMIN_ROLES.filter((role) =>
    hasPermission({ ...PRINCIPAL, roles: [role] }, 'reports:send')
  );
  assert.deepEqual([...allowed].sort(), ['internal_admin', 'platform_owner']);
});

test('the period is 30 days by default and only 7, 30 or 90', () => {
  assert.equal(activityReportPeriod(undefined), 30);
  assert.equal(activityReportPeriod('7'), 7);
  assert.equal(activityReportPeriod(90), 90);
  assert.throws(() => activityReportPeriod('15'), { code: 'ACTIVITY_REPORT_PERIOD_INVALID' });
});

test('recipients are merged once each, lowercased, and checked', () => {
  assert.deepEqual(
    activityReportRecipients(['Ana@Alternun.io'], [' ana@alternun.io ', 'socio@hotel.co', '']),
    ['ana@alternun.io', 'socio@hotel.co']
  );
  assert.throws(() => activityReportRecipients([], []), {
    code: 'ACTIVITY_REPORT_RECIPIENTS_REQUIRED',
  });
  assert.throws(
    () => activityReportRecipients([], ['not-an-email']),
    (error) => {
      assert.equal(error.code, 'ACTIVITY_REPORT_EMAIL_INVALID');
      assert.deepEqual(error.details, { invalid: ['not-an-email'] });
      return true;
    }
  );
  const many = Array.from({ length: 21 }, (_, i) => `p${i}@x.co`);
  assert.throws(() => activityReportRecipients(many), {
    code: 'ACTIVITY_REPORT_TOO_MANY_RECIPIENTS',
  });
});

test('the raw report is read as numbers and lists, whatever the database returns', () => {
  const report = mapActivityReport(raw({ enterprises: 'nope' }), 30, true);
  assert.equal(report.totals.airsIssued, 45000);
  assert.deepEqual(report.totals.airsBySource, [
    { key: 'referral_bonus', count: 190, airs: 19000 },
  ]);
  assert.deepEqual(report.totals.airsReportsByStatus, [{ key: 'released', count: 13, airs: 6500 }]);
  assert.deepEqual(report.projects[0].allies, ['Swing Golf']);
  assert.equal(report.projects[0].comments, 0);
  assert.deepEqual(report.enterprises, []);
  assert.equal(mapActivityReport({}, 7, false).totals.people, 0);
});

test('the email is in Spanish, escapes names and marks testnet data', () => {
  const testnet = renderActivityReportEmail(mapActivityReport(raw(), 30, false));
  assert.match(
    testnet.subject,
    /^\[Testnet\] Reporte de actividad de Airs · 2 de diciembre de 2026$/
  );
  assert.match(testnet.html, /ambiente de pruebas/);
  assert.match(testnet.html, /Río &lt;Gaira&gt;/);
  assert.doesNotMatch(testnet.html, /<Gaira>/);
  assert.match(testnet.html, /1\.200 \(\+85\)/);
  assert.match(testnet.html, /Hotel Taybo Kai \(Hoteles Taybo\)/);
  assert.match(testnet.text, /- Referidos: 19\.000 Airs en 190 registros/);
  assert.match(testnet.text, /- Entregado: 13 \(6\.500 Airs\)/);

  const production = renderActivityReportEmail(mapActivityReport(raw(), 30, true));
  assert.doesNotMatch(production.subject, /Testnet/);
  assert.doesNotMatch(production.html, /ambiente de pruebas/);

  const empty = renderActivityReportEmail(mapActivityReport({ totals: {} }, 7, true));
  assert.match(empty.html, /Sin datos todavía/);
});

test('production leaves testnet rows out; testnet keeps them', async () => {
  const repo = repository();
  const service = new ActivityReportService(repo, async () => ({ sent: true, skipped: false }));
  const now = new Date('2026-12-02T15:00:00Z');
  const prod = await service.preview('7', { APP_STAGE: 'production' }, now);
  assert.equal(prod.production, true);
  assert.deepEqual(repo.calls.report[0], {
    since: '2026-11-25T15:00:00.000Z',
    includeTestnet: false,
  });
  await service.preview(undefined, { APP_STAGE: 'dev' }, now);
  assert.equal(repo.calls.report[1].includeTestnet, true);
  assert.deepEqual(await service.recipients(), [
    { email: 'ana@alternun.io', role: 'platform_owner' },
  ]);
});

test('each recipient gets their own email; failures are listed and the send is audited', async () => {
  const repo = repository();
  const sentTo = [];
  const service = new ActivityReportService(repo, async ({ to, email }) => {
    sentTo.push({ to, subject: email.subject });
    if (to === 'down@x.co') throw new Error('smtp down');
    return { sent: to !== 'bounce@x.co', skipped: false };
  });
  const result = await service.send(
    PRINCIPAL,
    { days: 7, adminEmails: ['ana@alternun.io'], extraEmails: ['down@x.co', 'bounce@x.co'] },
    'req-1',
    { APP_STAGE: 'production' }
  );
  assert.deepEqual(result, { sent: ['ana@alternun.io'], failed: ['down@x.co', 'bounce@x.co'] });
  assert.deepEqual(
    sentTo.map((s) => s.to),
    ['ana@alternun.io', 'down@x.co', 'bounce@x.co']
  );
  assert.ok(sentTo.every((s) => s.subject.startsWith('Reporte de actividad de Airs')));
  assert.deepEqual(repo.calls.audit[0], {
    actor: { issuer: 'https://sso.test', subject: 'owner-1', roles: ['platform_owner'] },
    metadata: {
      days: 7,
      recipients: ['ana@alternun.io', 'down@x.co', 'bounce@x.co'],
      sent: 1,
      failed: 2,
    },
  });
});

test('without email configured nothing is sent and the admin is told', async () => {
  const repo = repository();
  const service = new ActivityReportService(repo, async () => ({
    sent: false,
    skipped: true,
    reason: 'smtp_not_configured',
  }));
  await assert.rejects(
    service.send(PRINCIPAL, { extraEmails: ['a@x.co'] }),
    (error) =>
      error instanceof MarketplaceApiError && error.code === 'ACTIVITY_REPORT_EMAIL_UNAVAILABLE'
  );
  assert.equal(repo.calls.audit.length, 0);
  await assert.rejects(service.send(PRINCIPAL, {}), {
    code: 'ACTIVITY_REPORT_RECIPIENTS_REQUIRED',
  });
});
