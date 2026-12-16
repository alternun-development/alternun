import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import PublicHeaderActions from '../PublicHeaderActions';

const mockToggleTheme = jest.fn();
jest.mock('../../i18n/useAppTranslation', () => ({
  useAppTranslation: () => ({ t: (key) => key }),
}));
jest.mock('../../settings/AppPreferencesProvider', () => ({
  useAppPreferences: () => ({
    themeMode: 'dark',
    language: 'es',
    toggleThemeMode: mockToggleTheme,
    cycleLanguage: jest.fn(),
  }),
}));

function render(props) {
  let tree;
  act(() => {
    tree = renderer.create(
      <PublicHeaderActions
        isDark
        primaryLabel='Sign In / Create Account'
        primaryTestID='header-primary'
        onPrimary={jest.fn()}
        {...props}
      />
    );
  });
  return tree;
}
const byId = (tree, id) => tree.root.findAll((node) => node.props.testID === id);
const texts = (tree) => tree.root.findAllByType(Text).map((node) => node.props.children);

it('shows the sign-in pill and runs its action', () => {
  const onPrimary = jest.fn();
  const tree = render({ onPrimary });
  expect(texts(tree)).toContain('Sign In / Create Account');
  act(() => byId(tree, 'header-primary')[0].props.onPress());
  expect(onPrimary).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});

it('opens the settings menu with theme, language and more settings', () => {
  const onOpenSettings = jest.fn();
  const tree = render({ onOpenSettings, compact: true, isDark: false });
  expect(byId(tree, 'public-header-settings-menu')).toHaveLength(0);

  act(() => byId(tree, 'public-header-settings')[0].props.onPress());
  expect(byId(tree, 'public-header-settings-menu').length).toBeGreaterThan(0);
  expect(texts(tree)).toEqual(
    expect.arrayContaining(['labels.theme', 'labels.language', 'navigation.moreSettings'])
  );

  const moreSettings = tree.root
    .findAll((node) => typeof node.props.onPress === 'function')
    .find(
      (node) =>
        node.findAll((child) => child.props.children === 'navigation.moreSettings').length > 0
    );
  act(() => moreSettings.props.onPress());
  expect(onOpenSettings).toHaveBeenCalledTimes(1);
  expect(byId(tree, 'public-header-settings-menu')).toHaveLength(0);
  act(() => tree.unmount());
});

it('closes the menu when the main pill is pressed and hides more settings without a handler', () => {
  const tree = render();
  act(() => byId(tree, 'public-header-settings')[0].props.onPress());
  expect(texts(tree)).not.toContain('navigation.moreSettings');
  act(() => byId(tree, 'header-primary')[0].props.onPress());
  expect(byId(tree, 'public-header-settings-menu')).toHaveLength(0);
  act(() => tree.unmount());
});
