import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { useDiscoverCatalog } from '../useDiscoverCatalog';

const mockProjects = jest.fn();
const mockEnterprises = jest.fn();
jest.mock('../../../app/explore', () => ({
  loadMarketplaceProjects: (...args) => mockProjects(...args),
}));
jest.mock('../../marketplace/MarketplaceEnterpriseDirectory', () => ({
  loadMarketplaceEnterprises: (...args) => mockEnterprises(...args),
}));

const project = (slug) => ({
  slug,
  title: slug,
  place: 'Colombia',
  description: '',
  imageUrl: null,
  logoUrl: null,
});
const enterprise = (slug) => ({
  slug,
  displayName: slug,
  countryCode: null,
  logo: null,
  location: { municipality: 'Bogotá' },
});

let latest;
function Probe() {
  latest = useDiscoverCatalog('es');
  return null;
}

async function mount() {
  let tree;
  await act(async () => {
    tree = renderer.create(<Probe />);
    await Promise.resolve();
    await Promise.resolve();
  });
  return tree;
}

afterEach(() => {
  mockProjects.mockReset();
  mockEnterprises.mockReset();
});

it('mixes projects and enterprises once both load', async () => {
  mockProjects.mockResolvedValue([project('p1'), project('p2')]);
  mockEnterprises.mockResolvedValue([enterprise('e1')]);
  const tree = await mount();
  expect(latest.status).toBe('ready');
  expect(latest.items.map((item) => item.slug)).toEqual(['p1', 'e1', 'p2']);
  expect(mockProjects).toHaveBeenCalledWith('es', expect.anything());
  act(() => tree.unmount());
});

it('still shows one directory when the other fails', async () => {
  mockProjects.mockRejectedValue(new Error('down'));
  mockEnterprises.mockResolvedValue([enterprise('e1')]);
  const tree = await mount();
  expect(latest.status).toBe('ready');
  expect(latest.items.map((item) => item.kind)).toEqual(['enterprise']);
  act(() => tree.unmount());
});

it('reports an error when both fail, and retries', async () => {
  mockProjects.mockRejectedValue(new Error('down'));
  mockEnterprises.mockRejectedValue(new Error('down'));
  const tree = await mount();
  expect(latest.status).toBe('error');

  mockProjects.mockResolvedValue([project('p1')]);
  mockEnterprises.mockResolvedValue([]);
  await act(async () => {
    latest.retry();
    await Promise.resolve();
    await Promise.resolve();
  });
  expect(latest.status).toBe('ready');
  expect(latest.items).toHaveLength(1);
  act(() => tree.unmount());
});
