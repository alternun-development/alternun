import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

let viteServer;
let marketplaceCopy;
let marketplaceErrorMessage;
let reports;
let catalog;

function report() {
  return {
    generatedAt: '2026-12-02T15:00:00Z',
    since: '2026-11-02T15:00:00Z',
    periodDays: 30,
    production: true,
    scope: { kind: 'platform', id: null, name: null },
    totals: {
      people: 1200,
      peopleRecent: 85,
      airsIssued: 45000,
      airsIssuedRecent: 0,
      airsBySource: [],
      airsReportsByStatus: [],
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
    projects: [],
    enterprises: [],
  };
}

before(async () => {
  viteServer = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    logLevel: 'silent',
    server: { middlewareMode: true },
  });
  ({ marketplaceCopy, marketplaceErrorMessage } = await viteServer.ssrLoadModule(
    '/src/marketplace/copy.ts'
  ));
  reports = await viteServer.ssrLoadModule('/src/marketplace/activity-reports.ts');
  catalog = await viteServer.ssrLoadModule('/src/resources/catalog.ts');
});

after(async () => {
  await viteServer?.close();
});

test('the reports tab is only for Alternun admins', () => {
  const resource = catalog.getAdminResource('marketplace-reports');
  assert.equal(resource.list, '/reports');
  assert.deepEqual(resource.surfaces, ['internal']);
  assert.ok(!catalog.partnerAdminResourceNames.includes('marketplace-reports'));
});

test('typed emails are split, lowercased and checked', () => {
  assert.deepEqual(reports.parseEmailList(' Ana@Hotel.co, ops@hotel.co;\nana@hotel.co  nope '), {
    emails: ['ana@hotel.co', 'ops@hotel.co'],
    invalid: ['nope'],
  });
  assert.deepEqual(reports.parseEmailList(''), { emails: [], invalid: [] });
  assert.deepEqual(
    reports.reportRecipients(['ana@alternun.io'], ['ANA@alternun.io', 'ops@hotel.co']),
    ['ana@alternun.io', 'ops@hotel.co']
  );
});

test('totals show what the period added only when it added something', () => {
  assert.equal(reports.withRecent(1200, 85), '1,200 (+85)');
  assert.equal(reports.withRecent(45000, 0), '45,000');
  const kpis = reports.activityReportKpis(report());
  assert.deepEqual(kpis[0], { label: marketplaceCopy.reports.kpis.people, value: '1,200 (+85)' });
  assert.equal(
    kpis.find((kpi) => kpi.label === marketplaceCopy.reports.kpis.codes).value,
    '6 / 10'
  );
  assert.equal(reports.activityReportUrl(7), '/v1/admin/reports/activity?days=7');
});

test('sources and statuses read as words, unknown ones as they come', () => {
  assert.equal(reports.airsSourceLabel('referral_bonus'), 'Referrals');
  assert.equal(reports.airsSourceLabel('new_source'), 'new_source');
  assert.equal(reports.airsSourceLabel('constructor'), 'constructor');
  assert.equal(reports.airsReportStatusLabel('released'), 'Released');
});

test('send errors and the button explain themselves', () => {
  assert.equal(
    marketplaceErrorMessage({ code: 'ACTIVITY_REPORT_EMAIL_UNAVAILABLE' }),
    marketplaceCopy.errors.ACTIVITY_REPORT_EMAIL_UNAVAILABLE
  );
  assert.equal(marketplaceCopy.reports.send.button(0), 'Choose recipients');
  assert.equal(marketplaceCopy.reports.send.button(1), 'Send to 1 person');
  assert.equal(marketplaceCopy.reports.send.button(3), 'Send to 3 people');
});

test('the report can be limited to one enterprise or one project', () => {
  const id = 'e-1';
  assert.equal(
    reports.activityReportUrl(30, { kind: 'enterprise', id }),
    '/v1/admin/reports/activity?days=30&enterpriseId=e-1'
  );
  assert.equal(
    reports.activityReportUrl(7, { kind: 'project', id: 'p-1' }),
    '/v1/admin/reports/activity?days=7&projectId=p-1'
  );
  assert.deepEqual(reports.scopeBody({ kind: 'platform' }), {});
  assert.deepEqual(reports.scopeBody({ kind: 'project', id: 'p-1' }), { projectId: 'p-1' });
  for (const scope of [{ kind: 'platform' }, { kind: 'enterprise', id }, { kind: 'project', id }]) {
    assert.deepEqual(reports.parseScopeValue(reports.scopeValue(scope)), scope);
  }
  assert.deepEqual(reports.parseScopeValue('nonsense'), { kind: 'platform' });
  assert.equal(
    reports.scopeOptionLabel({
      kind: 'enterprise',
      id,
      name: 'Hotel Taybo Kai',
      parent: 'Hoteles Taybo',
    }),
    'Hotel Taybo Kai (Hoteles Taybo)'
  );
});

test('an enterprise or project report leaves the platform numbers out', () => {
  const copy = marketplaceCopy.reports.kpis;
  const base = report();
  const enterprise = {
    ...base,
    scope: { kind: 'enterprise', id: 'e-1', name: 'Hoteles Taybo' },
    totals: { ...base.totals, people: null, peopleRecent: null },
  };
  const labels = reports.activityReportKpis(enterprise).map((kpi) => kpi.label);
  assert.ok(!labels.includes(copy.people));
  assert.ok(labels.includes(copy.enterprises));
  const project = { ...enterprise, scope: { kind: 'project', id: 'p-1', name: 'Batis' } };
  const projectLabels = reports.activityReportKpis(project).map((kpi) => kpi.label);
  assert.ok(!projectLabels.includes(copy.enterprises));
  assert.ok(!projectLabels.includes(copy.codes));
  assert.ok(projectLabels.includes(copy.projectClients));
});
