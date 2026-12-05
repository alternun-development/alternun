import React from 'react';
import { act, create } from 'react-test-renderer';
import { ManageHistorySection } from '../ManageHistorySection';
import { personLine, personLines, rolesLabel, statusLabel, stepKey } from '../historyLabels';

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
// Keys come back as they are (or as their fallback), so the tests read what the screen asked for.
const t = (key, params, fallback) =>
  key.startsWith('profile.roles.labels.')
    ? `Role ${key.split('.').pop()}`
    : key.startsWith('manage.report.history.stepActions.')
    ? key
    : params
    ? `${key} ${JSON.stringify(params)}`
    : fallback !== undefined
    ? fallback
    : key;

const person = (overrides = {}) => ({
  email: 'gus@guest.co',
  name: 'Gus Guest',
  username: 'gus',
  ...overrides,
});
const actor = (overrides = {}) => ({
  email: 'mo@taybo.co',
  name: 'Mo Moderator',
  username: 'mo',
  roles: ['project_moderator'],
  system: false,
  ...overrides,
});

function item(id, overrides = {}) {
  return {
    id,
    kind: 'airs_sent',
    occurredAt: '2026-12-04T10:00:00Z',
    actor: actor(),
    recipient: person(),
    amount: 120,
    status: 'released',
    title: 'Noche de hotel',
    enterpriseName: 'Hoteles Taybo',
    projectName: 'Manglar Verde',
    ...overrides,
  };
}

function detail(overrides = {}) {
  return {
    item: item('e1'),
    recipient: {
      ...person(),
      hasAccount: true,
      referredBy: person({ name: 'Rita', username: 'rita' }),
    },
    report: {
      id: 'r1',
      status: 'released',
      amount: 120,
      concept: 'Noche de hotel',
      documentNumber: 'DOC-7',
      submittedAt: '2026-12-04T10:00:00Z',
      decisionKind: 'auto',
      decisionReason: null,
      releasedAt: '2026-12-04T10:05:00Z',
    },
    award: null,
    grant: null,
    code: null,
    steps: [
      {
        action: 'airs_report.approved',
        occurredAt: '2026-12-04T10:01:00Z',
        actor: actor({ system: true, roles: [] }),
        reason: 'reglas',
      },
    ],
    ...overrides,
  };
}

function setup(overrides = {}) {
  return {
    listHistory: jest.fn(async () => ({
      items: [item('e1'), item('e2', { kind: 'honor_award_sent', amount: null, status: null })],
      hasMore: false,
      nextOffset: 2,
    })),
    getHistoryItem: jest.fn(async () => detail()),
    ...overrides,
  };
}

async function render(client, kind = 'enterprise') {
  let renderer;
  await act(async () => {
    renderer = create(<ManageHistorySection kind={kind} client={client} palette={palette} t={t} />);
  });
  return renderer;
}

const byId = (r, id) => r.root.findAll((node) => node.props.testID === id && node.props.onPress);
const has = (r, text) => JSON.stringify(r.toJSON()).includes(text);

describe('ManageHistorySection', () => {
  it('lists each action with who did it, to whom, and how much', async () => {
    const client = setup();
    const r = await render(client, 'project');
    expect(client.listHistory).toHaveBeenCalledWith(0);
    expect(has(r, 'manage.report.history.intro.project')).toBe(true);
    expect(has(r, 'manage.report.history.kinds.airs_sent')).toBe(true);
    expect(has(r, 'manage.report.history.kinds.honor_award_sent')).toBe(true);
    // The actor is named with their role, the recipient with name, email and username.
    expect(has(r, 'Mo Moderator · mo@taybo.co · @mo')).toBe(true);
    expect(has(r, 'Role project_moderator')).toBe(true);
    expect(has(r, 'Gus Guest · gus@guest.co · @gus')).toBe(true);
    expect(has(r, 'Manglar Verde · Hoteles Taybo')).toBe(true);
    expect(byId(r, 'manage-history-more')).toHaveLength(0);
  });

  it('names the platform when it acted on its own and says so when nobody is known', async () => {
    const client = setup({
      listHistory: jest.fn(async () => ({
        items: [
          item('s1', { actor: actor({ system: true, roles: [], email: null, name: null }) }),
          item('s2', {
            actor: actor({ email: null, name: null, username: null, roles: [] }),
            recipient: null,
            amount: null,
            status: 'pending',
            title: null,
          }),
        ],
        hasMore: false,
        nextOffset: 2,
      })),
    });
    const r = await render(client);
    expect(has(r, 'manage.report.history.system')).toBe(true);
    expect(has(r, 'manage.report.history.unknownActor')).toBe(true);
  });

  it('says when there is nothing yet', async () => {
    const r = await render(
      setup({ listHistory: jest.fn(async () => ({ items: [], hasMore: false, nextOffset: 0 })) })
    );
    expect(has(r, 'manage.report.history.empty')).toBe(true);
  });

  it('adds the next page below the first one', async () => {
    const listHistory = jest
      .fn()
      .mockResolvedValueOnce({ items: [item('a1')], hasMore: true, nextOffset: 1 })
      .mockResolvedValueOnce({ items: [item('a2')], hasMore: false, nextOffset: 2 });
    const r = await render(setup({ listHistory }));
    expect(byId(r, 'manage-history-item-a2')).toHaveLength(0);
    await act(async () => byId(r, 'manage-history-more')[0].props.onPress());
    expect(listHistory).toHaveBeenLastCalledWith(1);
    expect(byId(r, 'manage-history-item-a1')).toHaveLength(1);
    expect(byId(r, 'manage-history-item-a2')).toHaveLength(1);
    expect(byId(r, 'manage-history-more')).toHaveLength(0);
  });

  it('explains a failed load and tries again', async () => {
    const listHistory = jest
      .fn()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce({ items: [item('b1')], hasMore: false, nextOffset: 1 });
    const r = await render(setup({ listHistory }));
    expect(has(r, 'manage.report.history.errors.load')).toBe(true);
    await act(async () => byId(r, 'manage-history-retry')[0].props.onPress());
    expect(byId(r, 'manage-history-item-b1')).toHaveLength(1);
    expect(has(r, 'manage.report.history.errors.load')).toBe(false);
  });

  it('keeps what it has when the next page fails, and retries that page', async () => {
    const listHistory = jest
      .fn()
      .mockResolvedValueOnce({ items: [item('c1')], hasMore: true, nextOffset: 1 })
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce({ items: [item('c2')], hasMore: false, nextOffset: 2 });
    const r = await render(setup({ listHistory }));
    await act(async () => byId(r, 'manage-history-more')[0].props.onPress());
    expect(has(r, 'manage.report.history.errors.load')).toBe(true);
    expect(byId(r, 'manage-history-item-c1')).toHaveLength(1);
    await act(async () => byId(r, 'manage-history-retry')[0].props.onPress());
    expect(listHistory).toHaveBeenLastCalledWith(1);
    expect(byId(r, 'manage-history-item-c2')).toHaveLength(1);
  });

  it('opens the full detail of an entry and goes back to the list', async () => {
    const client = setup();
    const r = await render(client);
    await act(async () => byId(r, 'manage-history-item-e1')[0].props.onPress());
    expect(client.getHistoryItem).toHaveBeenCalledWith('e1');
    // Who sent it and with which role, who got it and who referred them.
    expect(has(r, 'manage.report.history.sentBy')).toBe(true);
    expect(has(r, 'Mo Moderator')).toBe(true);
    expect(has(r, 'Role project_moderator')).toBe(true);
    expect(has(r, 'manage.report.history.recipient')).toBe(true);
    expect(has(r, 'manage.report.history.referredBy')).toBe(true);
    expect(has(r, 'Rita · gus@guest.co')).toBe(false);
    expect(has(r, 'Rita')).toBe(true);
    expect(has(r, 'manage.report.history.decision.auto')).toBe(true);
    expect(has(r, 'manage.report.history.stepActions.airs_report_approved')).toBe(true);
    expect(has(r, 'manage.report.history.system')).toBe(true);

    await act(async () => byId(r, 'manage-history-back')[0].props.onPress());
    expect(byId(r, 'manage-history-item-e1')).toHaveLength(1);
  });

  it('says when the recipient has no account or no referrer', async () => {
    const client = setup({
      getHistoryItem: jest.fn(async () =>
        detail({
          recipient: {
            ...person({ name: null, username: null }),
            hasAccount: false,
            referredBy: null,
          },
        })
      ),
    });
    const r = await render(client);
    await act(async () => byId(r, 'manage-history-item-e1')[0].props.onPress());
    expect(has(r, 'manage.report.history.noAccount')).toBe(true);
    expect(has(r, 'manage.report.history.noReferrer')).toBe(true);
  });

  it('shows the grant, the award and the claim code with who redeemed it', async () => {
    const client = setup({
      getHistoryItem: jest.fn(async () =>
        detail({
          report: null,
          award: { title: 'Manglar Verde', eventName: 'Golf', nights: 3 },
          grant: {
            status: 'claimed',
            source: 'manual',
            reference: 'RES-2041',
            note: 'buen servicio',
            awardedAt: '2026-12-01T10:00:00Z',
            claimedAt: '2026-12-02T10:00:00Z',
            revokedAt: '2026-12-03T10:00:00Z',
          },
          code: {
            hint: 'K7P2',
            label: 'Congreso',
            maxRedemptions: 10,
            redemptionCount: 2,
            expiresAt: '2026-12-31T10:00:00Z',
            revokedAt: '2026-12-10T10:00:00Z',
            createdByEmail: 'ada@alternun.co',
            redemptions: [
              { redeemedAt: '2026-12-02T10:00:00Z', person: person() },
              {
                redeemedAt: '2026-12-03T10:00:00Z',
                person: person({ email: null, name: null, username: null }),
              },
            ],
          },
          steps: [],
        })
      ),
    });
    const r = await render(client);
    await act(async () => byId(r, 'manage-history-item-e1')[0].props.onPress());
    expect(has(r, 'Manglar Verde')).toBe(true);
    expect(has(r, 'manage.report.history.source.manual')).toBe(true);
    expect(has(r, 'RES-2041')).toBe(true);
    expect(has(r, 'buen servicio')).toBe(true);
    expect(has(r, 'K7P2')).toBe(true);
    expect(has(r, 'ada@alternun.co')).toBe(true);
    expect(has(r, 'Gus Guest · gus@guest.co · @gus')).toBe(true);
    expect(has(r, 'manage.report.history.steps')).toBe(false);
  });

  it('says when the detail cannot load', async () => {
    const client = setup({ getHistoryItem: jest.fn(async () => Promise.reject(new Error('x'))) });
    const r = await render(client);
    await act(async () => byId(r, 'manage-history-item-e1')[0].props.onPress());
    expect(has(r, 'manage.report.history.errors.detail')).toBe(true);
  });
});

describe('history labels', () => {
  it('keeps only what a person has, in a fixed order', () => {
    expect(personLines(person())).toEqual(['Gus Guest', 'gus@guest.co', '@gus']);
    expect(personLines(person({ name: null, username: null }))).toEqual(['gus@guest.co']);
    expect(personLines(null)).toEqual([]);
    expect(personLine(person({ email: null }))).toBe('Gus Guest · @gus');
  });

  it('names roles and statuses, falling back to what the server sent', () => {
    expect(rolesLabel(t, ['partner_operator', 'moderator'])).toBe(
      'Role partner_operator, Role moderator'
    );
    expect(statusLabel(t, 'weird')).toBe('weird');
    expect(stepKey('airs_report.approved')).toBe('airs_report_approved');
  });
});
