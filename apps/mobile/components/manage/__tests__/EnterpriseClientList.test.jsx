import React from 'react';
import { act, create } from 'react-test-renderer';
import { EnterpriseClientList } from '../EnterpriseClientList';
import { EnterpriseManageView } from '../EnterpriseManageView';

jest.mock('@alternun/ui', () => ({
  useTheme: () => ({
    theme: new Proxy({}, { get: (_target, key) => (key === 'isDark' ? false : '#000') }),
  }),
  ToastSystem: () => null,
}));

jest.mock('../../i18n/useAppTranslation', () => ({
  useAppTranslation: () => ({ t: (key) => key }),
}));

// The per-project view has its own tests; here it only has to appear.
jest.mock('../ManageClientsSection', () => ({
  ManageClientsSection: () => {
    const { Text } = require('react-native');
    return <Text testID='manage-clients-section-stub'>projects</Text>;
  },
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

const KAI = { enterpriseId: 'kai', name: 'Hotel Taybo Kai' };
const BEACH = { enterpriseId: 'beach', name: 'Hotel Taybo Beach' };
function person(email, overrides = {}) {
  return {
    email,
    name: null,
    hasAccount: true,
    venues: [KAI],
    sources: ['desk'],
    firstSeenAt: '2026-11-01T10:00:00.000Z',
    lastSeenAt: '2026-11-20T10:00:00.000Z',
    interactions: 1,
    ...overrides,
  };
}

const mounted = [];
afterEach(() => {
  act(() => mounted.splice(0).forEach((renderer) => renderer.unmount()));
});

async function render(element) {
  let renderer;
  await act(async () => {
    renderer = create(element);
    await Promise.resolve();
    await Promise.resolve();
  });
  mounted.push(renderer);
  return renderer;
}
const byId = (r, id) => r.root.findAll((node) => node.props.testID === id);
const textOf = (node) =>
  node
    .findAll((child) => typeof child.props.children === 'string')
    .map((child) => child.props.children)
    .join(' ');

describe('EnterpriseClientList', () => {
  it('lists each person with where and how they were served', async () => {
    const load = jest.fn(async () => [
      person('ada@example.com', {
        name: 'Ada',
        venues: [BEACH, KAI],
        sources: ['code', 'desk'],
        interactions: 3,
      }),
      person('bo@example.com', { hasAccount: false }),
    ]);
    const r = await render(
      <EnterpriseClientList load={load} enterpriseName='Hoteles Taybo' palette={palette} t={t} />
    );
    expect(load).toHaveBeenCalledTimes(1);
    expect(textOf(byId(r, 'enterprise-client-list-page-range')[0])).toContain('"count":2');
    const ada = textOf(byId(r, 'enterprise-client-ada@example.com')[0]);
    expect(ada).toContain('Ada');
    expect(ada).toContain('Hotel Taybo Beach');
    expect(ada).toContain('manage.enterprise.clients.sources.code');
    expect(ada).toContain('manage.enterprise.clients.hasAccount');
    expect(ada).toContain('"count":3');
    expect(textOf(byId(r, 'enterprise-client-bo@example.com')[0])).toContain(
      'manage.enterprise.clients.noAccount'
    );
  });

  it('filters by venue and by search, and says when nothing matches', async () => {
    const load = async () => [
      person('ada@example.com', { venues: [BEACH] }),
      person('bo@example.com', { venues: [KAI] }),
    ];
    const r = await render(
      <EnterpriseClientList load={load} enterpriseName='Hoteles Taybo' palette={palette} t={t} />
    );
    const bar = r.root.findAll(
      (node) =>
        node.props.testID === 'enterprise-client-list-search' &&
        typeof node.props.onChangeFilter === 'function'
    )[0];
    expect(bar.props.filters.map((item) => item.key)).toEqual(['all', 'beach', 'kai']);
    await act(async () => bar.props.onChangeFilter('kai'));
    expect(byId(r, 'enterprise-client-ada@example.com')).toHaveLength(0);
    expect(byId(r, 'enterprise-client-bo@example.com').length).toBeGreaterThan(0);
    await act(async () => bar.props.onChangeFilter('all'));
    await act(async () => bar.props.onChangeText('ADA'));
    expect(byId(r, 'enterprise-client-bo@example.com')).toHaveLength(0);
    await act(async () => bar.props.onChangeText('nobody'));
    expect(JSON.stringify(r.toJSON())).toContain('manage.enterprise.clients.noMatch');
  });

  it('pages the clients with the range shown and a choice of page size', async () => {
    const many = Array.from({ length: 30 }, (_, index) => person(`p${index}@example.com`));
    const r = await render(
      <EnterpriseClientList
        load={async () => many}
        enterpriseName='Hoteles Taybo'
        palette={palette}
        t={t}
      />
    );
    const rows = () =>
      r.root.findAll(
        (node) => /^enterprise-client-p\d+@/.test(node.props.testID ?? '') && node.type === 'View'
      ).length;
    const range = () => textOf(byId(r, 'enterprise-client-list-page-range')[0]);
    const press = async (id) => {
      const target = r.root.findAll(
        (node) => node.props.testID === id && typeof node.props.onPress === 'function'
      )[0];
      await act(async () => target.props.onPress());
    };
    expect(rows()).toBe(10);
    expect(range()).toContain('"count":30');
    expect(range()).toContain('"from":1');
    expect(range()).toContain('"to":10');
    await press('enterprise-client-list-page-next');
    expect(rows()).toBe(10);
    expect(range()).toContain('"from":11');
    // A new page size starts over from the first page.
    await press('enterprise-client-list-page-size-25');
    expect(rows()).toBe(25);
    expect(range()).toContain('"to":25');
    await press('enterprise-client-list-page-next');
    expect(rows()).toBe(5);
    expect(range()).toContain('"to":30');
  });

  it('explains an empty list and retries after a failure', async () => {
    const load = jest.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce([]);
    const r = await render(
      <EnterpriseClientList load={load} enterpriseName='Hoteles Taybo' palette={palette} t={t} />
    );
    expect(JSON.stringify(r.toJSON())).toContain('manage.enterprise.clients.error');
    const retry = r.root.findAll(
      (node) =>
        node.props.testID === 'enterprise-client-list-retry' &&
        typeof node.props.onPress === 'function'
    )[0];
    await act(async () => {
      retry.props.onPress();
      await Promise.resolve();
    });
    expect(load).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(r.toJSON())).toContain('manage.enterprise.clients.empty');
  });
});

describe('EnterpriseManageView clients tab', () => {
  it('opens on the client list and switches to the clients by project', async () => {
    const overview = {
      enterprise: { id: 'e1', slug: 'hoteles-taybo', displayName: 'Hoteles Taybo' },
      roles: ['partner_operator'],
      isGlobalAdmin: false,
      can: { editInfo: false, images: false, products: false, team: false, clients: true },
    };
    const listClientList = jest.fn(async () => [person('ada@example.com')]);
    const client = { overview: jest.fn(async () => overview), listClientList };
    const r = await render(
      <EnterpriseManageView
        client={client}
        palette={palette}
        t={t}
        onBack={() => undefined}
        canPickFiles={false}
        clientsClient={{}}
      />
    );
    expect(byId(r, 'enterprise-client-list').length).toBeGreaterThan(0);
    expect(listClientList).toHaveBeenCalledTimes(1);
    const projects = r.root.findAll(
      (node) =>
        node.props.testID === 'enterprise-clients-view-projects' &&
        typeof node.props.onPress === 'function'
    )[0];
    await act(async () => projects.props.onPress());
    expect(byId(r, 'manage-clients-section-stub').length).toBeGreaterThan(0);
    expect(byId(r, 'enterprise-client-list')).toHaveLength(0);
  });
});
