import React from 'react';
import renderer, { act } from 'react-test-renderer';
import DiscoverBrowser from '../DiscoverBrowser';

const mockPush = jest.fn();
const mockRetry = jest.fn();
let mockCatalog;
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('lucide-react-native', () => ({
  ArrowRight: () => null,
  Building2: () => null,
  ChevronLeft: () => null,
  Compass: () => null,
  ChevronRight: () => null,
  LayoutGrid: () => null,
  List: () => null,
  MapPin: () => null,
  Rows3: () => null,
  Search: () => null,
  SlidersHorizontal: () => null,
  Sprout: () => null,
  X: () => null,
}));
// The pagination lives next to the explorer's search bar, which reads the UI theme.
jest.mock('@alternun/ui', () => ({ useTheme: () => ({ theme: {} }) }));
jest.mock('../../common/ProgressiveImage', () => ({ __esModule: true, default: () => null }));
jest.mock('../../i18n/useAppTranslation', () => ({
  useAppTranslation: () => ({
    t: (key, params) => (params?.query ? `${key}:${params.query}` : key),
  }),
}));
jest.mock('../../settings/AppPreferencesProvider', () => ({
  useAppPreferences: () => ({ language: 'es' }),
}));
jest.mock('../useDiscoverCatalog', () => ({ useDiscoverCatalog: () => mockCatalog }));

const item = (kind, slug, title, place = null, region = null) => ({
  kind,
  slug,
  title,
  place,
  summary: null,
  imageUrl: kind === 'project' ? 'https://cdn.example/a.png' : null,
  imageBlurhash: null,
  logoUrl: kind === 'enterprise' ? 'https://cdn.example/logo.png' : null,
  category: kind === 'project' ? 'conservation' : null,
  sector: kind === 'enterprise' ? 'Turismo' : null,
  region,
});

const ITEMS = [
  item('project', 'batis', 'Fundación Batis', 'Puerto Colombia', 'Atlántico'),
  item('enterprise', 'swing-golf', 'Swing Golf', 'Bogotá', 'Cundinamarca'),
  item('project', 'gaira', 'Río Gaira', 'Santa Marta', 'Magdalena'),
  item('enterprise', 'taybo', 'Hoteles Taybo', 'Santa Marta', 'Magdalena'),
];

function render(props = {}) {
  let tree;
  act(() => {
    tree = renderer.create(<DiscoverBrowser isDark {...props} />);
  });
  // Cards render once the grid knows its width.
  act(() => {
    tree.root
      .findAll((node) => node.props.style && node.props.onLayout && !node.props.testID)
      .forEach((node) => node.props.onLayout({ nativeEvent: { layout: { width: 1000 } } }));
  });
  return tree;
}

const byId = (tree, id) => tree.root.findAll((node) => node.props.testID === id);
const cards = (tree) =>
  tree.root
    .findAll(
      (node) =>
        typeof node.props.testID === 'string' &&
        node.props.testID.startsWith('discover-card-') &&
        typeof node.props.onPress === 'function'
    )
    .map((node) => node.props.testID)
    .filter((id, index, all) => all.indexOf(id) === index);

beforeEach(() => {
  mockCatalog = { items: ITEMS, status: 'ready', retry: mockRetry };
  mockPush.mockClear();
  mockRetry.mockClear();
});

const press = (tree, id) => act(() => byId(tree, id)[0].props.onPress());
const drawerOpen = (tree) =>
  tree.root.findAll((node) => node.props.facets && node.props.onChange)[0].props.visible;

it('searches, filters in the drawer and opens a profile', () => {
  const tree = render();
  expect(cards(tree)).toHaveLength(4);
  expect(byId(tree, 'discover-filters-open')[0].props.accessibilityLabel).toBe(
    'discover.filters.open'
  );

  act(() => byId(tree, 'discover-search')[0].props.onChangeText('santa marta'));
  expect(cards(tree)).toEqual(['discover-card-project-gaira', 'discover-card-enterprise-taybo']);

  press(tree, 'discover-filters-open');
  expect(drawerOpen(tree)).toBe(true);
  press(tree, 'discover-filters-kind-enterprise');
  expect(cards(tree)).toEqual(['discover-card-enterprise-taybo']);
  press(tree, 'discover-filters-apply');
  expect(drawerOpen(tree)).toBe(false);
  expect(byId(tree, 'discover-filters-open')[0].props.accessibilityLabel).toBe(
    'discover.filters.openActive'
  );

  press(tree, 'discover-card-enterprise-taybo');
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/explore/enterprise/[slug]',
    params: { slug: 'taybo' },
  });

  press(tree, 'discover-search-clear');
  expect(cards(tree)).toEqual([
    'discover-card-enterprise-swing-golf',
    'discover-card-enterprise-taybo',
  ]);
  act(() => tree.unmount());
});

it('switches the cards between grid, list and compact views', () => {
  const tree = render();
  const cardProps = () =>
    tree.root.findAll((node) => node.props.item && node.props.view).map((node) => node.props);
  const texts = () =>
    tree.root
      .findAll((node) => typeof node.props.children === 'string')
      .map((node) => node.props.children);

  expect(byId(tree, 'discover-view-switcher').length).toBeGreaterThan(0);
  // Grid: 2 columns (2 × 2 per page), whatever the width above a phone.
  expect(cardProps().every((props) => props.view === 'grid' && props.width === 492)).toBe(true);

  press(tree, 'discover-view-list');
  expect(cardProps().every((props) => props.view === 'list' && props.width === 1000)).toBe(true);
  // The explorer's page sizes: grid 4 (2 × 2), list 3, compact 6.
  expect(cards(tree)).toHaveLength(3);
  expect(texts()).toContain('discover.kind.project');

  press(tree, 'discover-view-compact');
  expect(cardProps().every((props) => props.view === 'compact' && props.width === 322)).toBe(true);
  expect(texts()).toContain('discover.kind.project · Puerto Colombia');
  expect(cards(tree)).toHaveLength(4);
  act(() => tree.unmount());
});

it('pages the results and starts over on a new search', () => {
  const tree = render({ pageSize: 3 });
  expect(cards(tree)).toHaveLength(3);
  press(tree, 'discover-page-next');
  expect(cards(tree)).toEqual(['discover-card-enterprise-taybo']);
  press(tree, 'discover-page-previous');
  expect(cards(tree)).toHaveLength(3);

  press(tree, 'discover-page-next');
  act(() => byId(tree, 'discover-search')[0].props.onChangeText('a'));
  expect(cards(tree)).toHaveLength(3);
  act(() => tree.unmount());
});

it('hands the search to the full page', () => {
  const onSeeAll = jest.fn();
  const tree = render({ pageSize: 2, onSeeAll, initialQuery: 'a' });
  expect(cards(tree)).toHaveLength(2);

  act(() => byId(tree, 'discover-search')[0].props.onChangeText('  golf '));
  act(() => byId(tree, 'discover-search')[0].props.onSubmitEditing());
  press(tree, 'discover-see-all');
  expect(onSeeAll.mock.calls).toEqual([['golf'], ['golf']]);
  act(() => tree.unmount());
});

it('puts the "Explore all" card and the aside in one row, stacked on narrow screens', () => {
  const { Text } = jest.requireActual('react-native');
  const tree = render({ onSeeAll: jest.fn(), aside: <Text>community total</Text> });
  const summary = () => byId(tree, 'discover-summary')[0];
  const flat = (style) => Object.assign({}, ...[].concat(style).filter(Boolean));
  expect(flat(summary().props.style).flexDirection).toBe('row');
  expect(byId(tree, 'discover-see-all')[0].props.accessibilityLabel).toBe(
    'discover.seeAll: discover.exploreCard.value'
  );
  expect(
    tree.root.findAll((node) => node.props.children === 'community total').length
  ).toBeGreaterThan(0);

  act(() => {
    tree.root
      .findAll((node) => node.props.style && node.props.onLayout && !node.props.testID)
      .forEach((node) => node.props.onLayout({ nativeEvent: { layout: { width: 400 } } }));
  });
  expect(flat(summary().props.style).flexDirection).toBe('column');
  act(() => tree.unmount());
});

it('focuses the search on each new request, not on mount', () => {
  let tree;
  act(() => {
    tree = renderer.create(<DiscoverBrowser isDark focusRequest={0} />);
  });
  // The test renderer's TextInput is a mock whose focus() is a jest.fn.
  const focus = tree.root.findAll(
    (node) => node.props.testID === 'discover-search' && node.instance?.focus
  )[0].instance.focus;
  expect(focus).not.toHaveBeenCalled();
  act(() => tree.update(<DiscoverBrowser isDark focusRequest={1} />));
  expect(focus).toHaveBeenCalledTimes(1);
  act(() => tree.update(<DiscoverBrowser isDark focusRequest={1} />));
  expect(focus).toHaveBeenCalledTimes(1);

  act(() => byId(tree, 'discover-search')[0].props.onFocus());
  act(() => byId(tree, 'discover-search')[0].props.onBlur());
  act(() => tree.unmount());
});

it('shows loading, error with retry, and empty states', () => {
  mockCatalog = { items: [], status: 'loading', retry: mockRetry };
  let tree = render();
  expect(byId(tree, 'discover-loading').length).toBeGreaterThan(0);
  act(() => tree.unmount());

  mockCatalog = { items: [], status: 'error', retry: mockRetry };
  tree = render({ isDark: false });
  press(tree, 'discover-retry');
  expect(mockRetry).toHaveBeenCalled();
  act(() => tree.unmount());

  mockCatalog = { items: ITEMS, status: 'ready', retry: mockRetry };
  tree = render({ initialQuery: 'nothing here' });
  expect(byId(tree, 'discover-empty')[0].props.children).toBe('discover.empty:nothing here');
  act(() => tree.unmount());

  // Bogotá only has a company, so "projects in Cundinamarca" finds nothing.
  tree = render();
  press(tree, 'discover-filters-open');
  press(tree, 'discover-filters-region-Cundinamarca');
  press(tree, 'discover-filters-kind-project');
  expect(byId(tree, 'discover-empty')[0].props.children).toBe('discover.emptyFilters');
  act(() => tree.unmount());

  mockCatalog = { items: [], status: 'ready', retry: mockRetry };
  tree = render();
  expect(byId(tree, 'discover-empty')[0].props.children).toBe('discover.none');
  act(() => tree.unmount());
});
