import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { AccessibilityInfo } from 'react-native';
import HeroDiscoverButton from '../HeroDiscoverButton';

let mockMotionLevel = 'full';
jest.mock('expo-blur', () => ({ BlurView: () => null }));
jest.mock('lucide-react-native', () => ({ ArrowRight: () => null, Search: () => null }));
jest.mock('../../settings/AppPreferencesProvider', () => ({
  useAppPreferences: () => ({ motionLevel: mockMotionLevel }),
}));

async function render(onPress, { reduceMotion = false } = {}) {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduceMotion);
  let tree;
  await act(async () => {
    tree = renderer.create(
      <HeroDiscoverButton label='Discover' onPress={onPress} isDark size={54} fontSize={15} />
    );
    await Promise.resolve();
  });
  return tree;
}

const button = (tree) => tree.root.findByProps({ testID: 'hero-discover-button' });

afterEach(() => {
  mockMotionLevel = 'full';
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it('opens into the labelled pill on a tap, then goes to discover once', async () => {
  jest.useFakeTimers();
  const onPress = jest.fn();
  const tree = await render(onPress);
  expect(button(tree).props.accessibilityLabel).toBe('Discover');
  // The label measures itself so the pill opens to its exact width.
  act(() => {
    tree.root
      .findAll((node) => typeof node.props.onLayout === 'function')[0]
      .props.onLayout({ nativeEvent: { layout: { width: 96 } } });
  });

  act(() => button(tree).props.onPress());
  act(() => button(tree).props.onPress());
  expect(onPress).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(400));
  expect(onPress).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});

it('goes straight away when hover or focus already opened it', async () => {
  jest.useFakeTimers();
  const onPress = jest.fn();
  const tree = await render(onPress);
  act(() => button(tree).props.onHoverIn());
  act(() => button(tree).props.onPress());
  expect(onPress).toHaveBeenCalledTimes(1);
  act(() => {
    button(tree).props.onHoverOut();
    button(tree).props.onFocus();
    button(tree).props.onBlur();
  });
  act(() => jest.advanceTimersByTime(400));
  act(() => tree.unmount());
});

it('does not animate with reduced motion or motion turned off', async () => {
  const onPress = jest.fn();
  const reduced = await render(onPress, { reduceMotion: true });
  act(() => button(reduced).props.onPress());
  expect(onPress).toHaveBeenCalledTimes(1);
  act(() => reduced.unmount());

  mockMotionLevel = 'off';
  const off = await render(onPress);
  act(() => button(off).props.onHoverIn());
  act(() => button(off).props.onPress());
  expect(onPress).toHaveBeenCalledTimes(2);
  act(() => off.unmount());
});
