import React from 'react';
import { AccessibilityInfo } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import EarnAirsCta from '../EarnAirsCta';

const mockPush = jest.fn();
let mockMotionLevel = 'full';
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('expo-image', () => ({ __esModule: true, Image: () => null }));
jest.mock('lucide-react-native', () => ({ ArrowRight: () => null }));
jest.mock('../../i18n/useAppTranslation', () => ({
  useAppTranslation: () => ({ t: (key) => key }),
}));
jest.mock('../../settings/AppPreferencesProvider', () => ({
  useAppPreferences: () => ({ motionLevel: mockMotionLevel }),
}));

const EXPLORER = { pathname: '/explore', params: { tab: 'enterprises' } };

async function render(props, { reduceMotion = false } = {}) {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduceMotion);
  let tree;
  await act(async () => {
    tree = renderer.create(<EarnAirsCta {...props} />);
    await Promise.resolve();
  });
  return tree;
}

const texts = (tree) => tree.root.findAll((node) => typeof node.props.children === 'string');
const hasText = (tree, key) => texts(tree).some((node) => node.props.children === key);
const button = (tree) => tree.root.findByProps({ testID: 'dashboard-earn-airs-button' });

afterEach(() => {
  mockPush.mockClear();
  mockMotionLevel = 'full';
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('blooms into the Airs symbol, then opens the explorer on the Enterprises tab', async () => {
  jest.useFakeTimers();
  const tree = await render({ balance: 30 });
  expect(button(tree).props.accessibilityLabel).toBe('dashboard.earnCta.button');

  act(() => button(tree).props.onPress());
  expect(mockPush).not.toHaveBeenCalled();
  // A second tap while it plays does not navigate twice.
  act(() => button(tree).props.onPress());
  act(() => jest.advanceTimersByTime(1500));
  expect(mockPush).toHaveBeenCalledTimes(1);
  expect(mockPush).toHaveBeenCalledWith(EXPLORER);
  act(() => tree.unmount());
});

it('condenses on hover and focus without navigating', async () => {
  jest.useFakeTimers();
  const tree = await render({ balance: 30 });
  act(() => {
    button(tree).props.onHoverIn();
    jest.advanceTimersByTime(600);
    button(tree).props.onHoverOut();
    button(tree).props.onFocus();
    button(tree).props.onBlur();
    jest.advanceTimersByTime(600);
  });
  expect(mockPush).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it('opens the explorer at once when motion is reduced or turned off', async () => {
  const reduced = await render({ balance: 30 }, { reduceMotion: true });
  act(() => button(reduced).props.onHoverIn());
  act(() => button(reduced).props.onPress());
  expect(mockPush).toHaveBeenCalledWith(EXPLORER);
  act(() => reduced.unmount());

  mockPush.mockClear();
  mockMotionLevel = 'off';
  const off = await render({ balance: 30 });
  act(() => button(off).props.onPress());
  expect(mockPush).toHaveBeenCalledWith(EXPLORER);
  act(() => off.unmount());
});

it('shows the button with its hint when the person already has Airs', async () => {
  const tree = await render({ balance: 30, isDark: false });
  expect(hasText(tree, 'dashboard.earnCta.button')).toBe(true);
  expect(hasText(tree, 'dashboard.earnCta.hint')).toBe(true);
  expect(hasText(tree, 'dashboard.earnCta.emptyTitle')).toBe(false);
  act(() => tree.unmount());
});

it('shows the empty state with the button as its only action at 0 Airs', async () => {
  const tree = await render({ balance: 0 });
  expect(hasText(tree, 'dashboard.earnCta.emptyTitle')).toBe(true);
  expect(hasText(tree, 'dashboard.earnCta.emptyText')).toBe(true);
  expect(hasText(tree, 'dashboard.earnCta.hint')).toBe(false);
  const actions = new Set(
    tree.root
      .findAll((node) => typeof node.props.onPress === 'function')
      .map((n) => n.props.onPress)
  );
  expect(actions.size).toBe(1);
  act(() => tree.unmount());
});

it('waits for the balance before showing the empty state', async () => {
  const loading = await render({ balance: 0, isLoading: true });
  expect(hasText(loading, 'dashboard.earnCta.emptyTitle')).toBe(false);
  act(() => loading.unmount());

  const unknown = await render({ balance: null });
  expect(hasText(unknown, 'dashboard.earnCta.emptyTitle')).toBe(false);
  act(() => unknown.unmount());
});
