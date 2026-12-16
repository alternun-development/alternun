import React from 'react';
import renderer, { act } from 'react-test-renderer';
import DiscoverFiltersDrawer from '../DiscoverFiltersDrawer';
import { emptyDiscoverFilters } from '../discoverCatalog';

let mockMotionLevel = 'off';
jest.mock('lucide-react-native', () => ({ SlidersHorizontal: () => null, X: () => null }));
jest.mock('../../i18n/useAppTranslation', () => ({
  useAppTranslation: () => ({
    // Only one category has a label, so the other falls back to its code.
    t: (key) => (key === 'explorer.categories.conservation' ? 'Conservation' : key),
  }),
}));
jest.mock('../../settings/AppPreferencesProvider', () => ({
  useAppPreferences: () => ({ motionLevel: mockMotionLevel }),
}));

const FACETS = {
  kinds: { all: 5, project: 3, enterprise: 2 },
  regions: [
    { value: 'Antioquia', count: 3 },
    { value: 'Magdalena', count: 2 },
  ],
  categories: [
    { value: 'conservation', count: 2 },
    { value: 'community', count: 1 },
  ],
  sectors: [{ value: 'Hotelería', count: 2 }],
};

let changes;
let onClose;
function render({ facets = FACETS, visible = true, initial = emptyDiscoverFilters() } = {}) {
  function Harness({ open }) {
    const [filters, setFilters] = React.useState(initial);
    return (
      <DiscoverFiltersDrawer
        visible={open}
        onClose={onClose}
        isDark
        filters={filters}
        onChange={(next) => {
          changes.push(next);
          setFilters(next);
        }}
        facets={facets}
        resultCount={3}
      />
    );
  }
  let tree;
  act(() => {
    tree = renderer.create(<Harness open={visible} />);
  });
  tree.setOpen = (open) => act(() => tree.update(<Harness open={open} />));
  return tree;
}

const byId = (tree, id) => tree.root.findAll((node) => node.props.testID === id);
const press = (tree, id) => act(() => byId(tree, id)[0].props.onPress());
const checked = (tree, id) => byId(tree, id)[0].props.accessibilityState.checked;
const last = () => changes[changes.length - 1];

beforeEach(() => {
  changes = [];
  onClose = jest.fn();
  mockMotionLevel = 'off';
});

it('offers every filter with its counts and labels', () => {
  const tree = render();
  ['type', 'region', 'category', 'sector', 'sort'].forEach((section) =>
    expect(byId(tree, `discover-filters-${section}`).length).toBeGreaterThan(0)
  );
  const texts = tree.root
    .findAll((node) => typeof node.props.children !== 'undefined' && node.type === 'Text')
    .map((node) => [].concat(node.props.children).join(''));
  expect(texts).toEqual(
    expect.arrayContaining(['discover.filter.all · 5', 'Conservation · 2', 'community · 1'])
  );
  expect(checked(tree, 'discover-filters-kind-all')).toBe(true);
  expect(checked(tree, 'discover-filters-sort-suggested')).toBe(true);
  // Nothing to clear yet.
  expect(byId(tree, 'discover-filters-clear')[0].props.disabled).toBe(true);
  act(() => tree.unmount());
});

it('toggles regions, categories and sectors, and sorts', () => {
  const tree = render();
  press(tree, 'discover-filters-region-Antioquia');
  press(tree, 'discover-filters-region-Magdalena');
  press(tree, 'discover-filters-region-Antioquia');
  expect(last().regions).toEqual(['Magdalena']);

  press(tree, 'discover-filters-category-conservation');
  press(tree, 'discover-filters-sector-Hotelería');
  press(tree, 'discover-filters-sort-az');
  expect(last()).toEqual({
    kind: 'all',
    regions: ['Magdalena'],
    categories: ['conservation'],
    sectors: ['Hotelería'],
    sort: 'az',
  });
  expect(checked(tree, 'discover-filters-category-conservation')).toBe(true);

  press(tree, 'discover-filters-clear');
  expect(last()).toEqual(emptyDiscoverFilters());
  act(() => tree.unmount());
});

it('drops the topics of the other kind when the type changes', () => {
  const tree = render({
    initial: { ...emptyDiscoverFilters(), categories: ['conservation'], sectors: ['Hotelería'] },
  });
  press(tree, 'discover-filters-kind-enterprise');
  expect(last()).toMatchObject({ kind: 'enterprise', categories: [], sectors: ['Hotelería'] });
  expect(byId(tree, 'discover-filters-category')).toHaveLength(0);

  press(tree, 'discover-filters-kind-project');
  expect(last()).toMatchObject({ kind: 'project', categories: [], sectors: [] });
  expect(byId(tree, 'discover-filters-sector')).toHaveLength(0);
  expect(byId(tree, 'discover-filters-category').length).toBeGreaterThan(0);
  act(() => tree.unmount());
});

it('hides filters with nothing to offer', () => {
  const tree = render({ facets: { ...FACETS, regions: [], categories: [], sectors: [] } });
  expect(byId(tree, 'discover-filters-region')).toHaveLength(0);
  expect(byId(tree, 'discover-filters-category')).toHaveLength(0);
  expect(byId(tree, 'discover-filters-sector')).toHaveLength(0);
  expect(byId(tree, 'discover-filters-sort').length).toBeGreaterThan(0);
  act(() => tree.unmount());
});

it('closes from the results button, the close button and the backdrop', () => {
  const tree = render();
  press(tree, 'discover-filters-apply');
  press(tree, 'discover-filters-close');
  press(tree, 'discover-filters-backdrop');
  expect(onClose).toHaveBeenCalledTimes(3);

  const modal = () => tree.root.findAll((node) => node.props.animationType === 'none')[0];
  expect(modal().props.visible).toBe(true);
  tree.setOpen(false);
  expect(modal().props.visible).toBe(false);
  act(() => tree.unmount());
});

it('slides in and out when motion is on', () => {
  jest.useFakeTimers();
  mockMotionLevel = 'full';
  const tree = render({ visible: false });
  const modal = () => tree.root.findAll((node) => node.props.animationType === 'none')[0];
  expect(modal().props.visible).toBe(false);
  tree.setOpen(true);
  expect(modal().props.visible).toBe(true);
  tree.setOpen(false);
  act(() => jest.advanceTimersByTime(1000));
  act(() => tree.unmount());
  jest.useRealTimers();
});
