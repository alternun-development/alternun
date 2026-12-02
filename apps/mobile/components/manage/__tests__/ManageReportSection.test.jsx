import React from 'react';
import { act, create } from 'react-test-renderer';
import { ManageReportSection, parseEmails, reportKpis } from '../ManageReportSection';

jest.mock('@alternun/ui', () => ({
  useTheme: () => ({
    theme: new Proxy({}, { get: (_target, key) => (key === 'isDark' ? false : '#000') }),
  }),
}));

const palette = {
  background: '#000',
  surface: '#111',
  border: '#222',
  text: '#fff',
  muted: '#999',
  primary: '#0f0',
  primaryDeep: '#0a0',
  fill: '#070',
  mist: '#030',
};
const t = (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key);

function report(overrides = {}) {
  return {
    generatedAt: '2026-12-02T15:00:00Z',
    periodDays: 30,
    production: true,
    scope: { kind: 'enterprise', id: 'taybo', name: 'Hoteles Taybo' },
    totals: {
      airsIssued: 900,
      airsIssuedRecent: 300,
      medalsAwarded: 9,
      medalsAwardedRecent: 0,
      enterpriseClients: 7,
      projectClients: 2,
      invitationsPending: 1,
      codesCreated: 10,
      codesRedeemed: 4,
      honorsPending: 0,
      projects: 1,
      projectsPublished: 1,
      enterprises: 1,
      subBrands: 3,
    },
    ...overrides,
  };
}

function setup(overrides = {}) {
  const client = {
    getReport: jest.fn(async () => report()),
    sendReport: jest.fn(async (_days, emails) => ({ sent: emails, failed: [] })),
    listTeam: jest.fn(async () => [
      { id: 'm1', role: 'partner_operator', status: 'active', memberEmail: 'Gloria@Taybo.co' },
      { id: 'm2', role: 'sub_admin', status: 'revoked', memberEmail: 'old@taybo.co' },
      { id: 'm3', role: 'sub_admin', status: 'active', memberEmail: null },
    ]),
    ...overrides,
  };
  return client;
}

async function render(client, kind = 'enterprise') {
  let renderer;
  await act(async () => {
    renderer = create(<ManageReportSection kind={kind} client={client} palette={palette} t={t} />);
  });
  return renderer;
}

const byId = (r, id) => r.root.findAll((node) => node.props.testID === id && node.props.onPress);
const textOf = (r, id) =>
  r.root
    .findAll((node) => node.props.testID === id)
    .map((node) => node.props.children)
    .find((children) => typeof children === 'string');

describe('ManageReportSection', () => {
  it('splits typed emails and reads the numbers with what the period added', () => {
    expect(parseEmails(' A@x.co, b@x.co;\na@x.co nope')).toEqual({
      emails: ['a@x.co', 'b@x.co'],
      invalid: ['nope'],
    });
    const kpis = reportKpis(report());
    expect(kpis.find((kpi) => kpi.key === 'airs').value).toBe('900 (+300)');
    expect(kpis.find((kpi) => kpi.key === 'medals').value).toBe('9');
    expect(kpis.find((kpi) => kpi.key === 'codes').value).toBe('4 / 10');
  });

  it('shows the report, changes the period and sends it to the team and typed emails', async () => {
    const client = setup();
    const r = await render(client);
    expect(client.getReport).toHaveBeenCalledWith(30);
    expect(textOf(r, 'enterprise-report-kpi-airs')).toBe('900 (+300)');
    // Only active members with an email are offered.
    expect(byId(r, 'enterprise-report-team-gloria@taybo.co')).toHaveLength(1);
    expect(byId(r, 'enterprise-report-team-old@taybo.co')).toHaveLength(0);

    await act(async () => byId(r, 'enterprise-report-period-7')[0].props.onPress());
    expect(client.getReport).toHaveBeenLastCalledWith(7);

    // Nothing chosen yet: the button cannot send.
    expect(byId(r, 'enterprise-report-send')[0].props.disabled).toBe(true);
    await act(async () => byId(r, 'enterprise-report-team-gloria@taybo.co')[0].props.onPress());
    const extra = r.root.findAll(
      (node) => node.props.testID === 'enterprise-report-extra' && node.props.onChangeText
    )[0];
    await act(async () => extra.props.onChangeText('socio@hotel.co, GLORIA@taybo.co'));
    await act(async () => byId(r, 'enterprise-report-send')[0].props.onPress());
    expect(client.sendReport).toHaveBeenCalledWith(7, ['gloria@taybo.co', 'socio@hotel.co']);
    expect(JSON.stringify(r.toJSON())).toContain('manage.report.sent_other');
  });

  it('refuses bad emails and explains a failed send', async () => {
    const client = setup({
      sendReport: jest.fn(async () => {
        const error = new Error('down');
        error.code = 'ACTIVITY_REPORT_EMAIL_UNAVAILABLE';
        throw error;
      }),
    });
    const r = await render(client);
    const extra = () =>
      r.root.findAll(
        (node) => node.props.testID === 'enterprise-report-extra' && node.props.onChangeText
      )[0];
    await act(async () => extra().props.onChangeText('nope'));
    expect(byId(r, 'enterprise-report-send')[0].props.disabled).toBe(true);
    expect(JSON.stringify(r.toJSON())).toContain('manage.report.invalid');
    await act(async () => extra().props.onChangeText('ok@hotel.co'));
    await act(async () => byId(r, 'enterprise-report-send')[0].props.onPress());
    expect(JSON.stringify(r.toJSON())).toContain(
      'manage.report.errors.ACTIVITY_REPORT_EMAIL_UNAVAILABLE'
    );
  });

  it('says when the report cannot load and when the team has no emails', async () => {
    const client = setup({
      getReport: jest.fn(async () => {
        throw new Error('down');
      }),
      listTeam: jest.fn(async () => []),
    });
    const r = await render(client);
    expect(
      r.root.findAll((node) => node.props.testID === 'enterprise-report-error').length
    ).toBeGreaterThan(0);
    expect(JSON.stringify(r.toJSON())).toContain('manage.report.noTeam');
  });

  it("shows a project only its own numbers, with the project's intro", async () => {
    const project = report({ scope: { kind: 'project', id: 'gaira', name: 'Río Gaira' } });
    expect(reportKpis(project).map((kpi) => kpi.key)).toEqual([
      'airs',
      'medals',
      'clients',
      'invitations',
    ]);
    // A project's clients are the project's own, not the enterprise's list.
    expect(reportKpis(project).find((kpi) => kpi.key === 'clients').value).toBe('2');

    const client = setup({ getReport: jest.fn(async () => project) });
    const r = await render(client, 'project');
    const json = JSON.stringify(r.toJSON());
    expect(json).toContain('manage.report.intro.project');
    expect(json).toContain('manage.report.detail.project');
    expect(r.root.findAll((node) => node.props.testID === 'enterprise-report-kpi-codes')).toHaveLength(0);
  });
});
