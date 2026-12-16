import React from 'react';
import renderer, { act } from 'react-test-renderer';
import DiscoverScreen from '../discover';
import Sitemap from '../_sitemap';
import PublicHeaderActions from '../../components/common/PublicHeaderActions';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams = {};
let mockUser = null;
jest.mock('expo-router', () => ({
  Redirect: () => null,
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('expo-image', () => ({ __esModule: true, Image: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }) => children,
}));
jest.mock('../../components/auth/AppAuthProvider', () => ({
  useAuth: () => ({ user: mockUser }),
}));
jest.mock('../../components/common/AppInfoFooter', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../components/discover/DiscoverBrowser', () => ({
  __esModule: true,
  default: 'MockDiscoverBrowser',
}));
jest.mock('../../components/i18n/useAppTranslation', () => ({
  useAppTranslation: () => ({ t: (key) => key }),
}));
jest.mock('../../components/settings/AppPreferencesProvider', () => ({
  useAppPreferences: () => ({ themeMode: 'dark' }),
}));

function render() {
  let tree;
  act(() => {
    tree = renderer.create(<DiscoverScreen />);
  });
  return tree;
}
const byId = (tree, id) => tree.root.findAll((node) => node.props.testID === id);

afterEach(() => {
  mockPush.mockClear();
  mockReplace.mockClear();
  mockParams = {};
  mockUser = null;
});

it('opens the search from the link and invites a visitor to create the account', () => {
  mockParams = { q: 'golf', kind: 'enterprise' };
  const tree = render();
  const browser = tree.root.findByType('MockDiscoverBrowser');
  expect(browser.props.initialQuery).toBe('golf');
  expect(browser.props.initialFilter).toBe('enterprise');

  act(() => byId(tree, 'discover-signup')[0].props.onPress());
  act(() => byId(tree, 'discover-signup-bottom')[0].props.onPress());
  expect(mockPush).toHaveBeenCalledTimes(2);
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/auth', params: { next: '/discover' } });

  act(() => byId(tree, 'discover-home')[0].props.onPress());
  expect(mockReplace).toHaveBeenCalledWith('/');

  const header = tree.root.findByType(PublicHeaderActions);
  expect(header.props.primaryLabel).toBe('landing.nav.signInCta');
  act(() => header.props.onOpenSettings());
  expect(mockPush).toHaveBeenCalledWith('/settings');
  act(() => tree.unmount());
});

it('ignores an unknown kind and sends a signed-in person to the Dashboard', () => {
  mockParams = { q: ['first', 'second'], kind: 'foundation' };
  mockUser = { id: 'u1' };
  const tree = render();
  const browser = tree.root.findByType('MockDiscoverBrowser');
  expect(browser.props.initialQuery).toBe('first');
  expect(browser.props.initialFilter).toBe('all');
  expect(byId(tree, 'discover-signup-card')).toHaveLength(0);
  act(() => byId(tree, 'discover-dashboard')[0].props.onPress());
  expect(mockReplace).toHaveBeenCalledWith('/');
  act(() => tree.unmount());
});

it('sends the old /_sitemap URL home', () => {
  let tree;
  act(() => {
    tree = renderer.create(<Sitemap />);
  });
  expect(tree.root.findByProps({ href: '/' })).toBeTruthy();
  act(() => tree.unmount());
});
