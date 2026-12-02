/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-floating-promises */
import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  GALLERY_AUTOPLAY_MS,
  GallerySlider,
  galleryIndexAt,
  gallerySlideWidth,
  galleryWrap,
} from '../GallerySlider';

const images = [
  { url: 'https://cdn.example/one.jpg', altText: 'Campo de práctica' },
  { url: 'https://cdn.example/two.jpg', altText: '' },
  { url: 'https://cdn.example/three.jpg', altText: 'Afiche del tour' },
];
const labels = {
  previous: 'Foto anterior',
  next: 'Foto siguiente',
  photo: (index: number, total: number) => `Foto ${index} de ${total}`,
  pause: 'Pausar la galería',
  play: 'Reproducir la galería',
};
const colors = { accent: '#0b5a5f', muted: '#ccc' };

let scrollTo: jest.Mock;

function render(
  props: Partial<React.ComponentProps<typeof GallerySlider>> = {}
): ReactTestRenderer {
  let renderer: ReactTestRenderer | undefined;
  act(() => {
    renderer = create(
      <GallerySlider
        images={images}
        fallbackAlt='Swing Golf Colombia'
        colors={colors}
        labels={labels}
        {...props}
      />,
      { createNodeMock: () => ({ scrollTo }) }
    );
  });
  return renderer!;
}

function layout(renderer: ReactTestRenderer, width = 400): void {
  act(() => {
    renderer.root
      .findByProps({ testID: 'gallery-slider' })
      .props.onLayout({ nativeEvent: { layout: { width } } });
  });
  // The jest ScrollView is a mock component: watch its own scrollTo.
  const instance = renderer.root.findAllByType(ScrollView as never)[0]?.instance as
    | { scrollTo: (options: unknown) => void }
    | undefined;
  if (instance) instance.scrollTo = scrollTo;
}

// The outermost node of each test id (Animated and Pressable wrap the same id twice).
const byTestId = (renderer: ReactTestRenderer, testID: string) =>
  renderer.root.findAll(
    (node) => node.props.testID === testID && node.parent?.props.testID !== testID
  );

beforeEach(() => {
  jest.useFakeTimers();
  scrollTo = jest.fn();
});

afterEach(() => {
  jest.useRealTimers();
});

const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const selectedDot = (renderer: ReactTestRenderer) =>
  byTestId(renderer, 'gallery-dot').findIndex((dot) => dot.props.accessibilityState.selected);

it('sizes photos so the neighbors peek in and finds the photo in focus', () => {
  expect(gallerySlideWidth(400)).toBe(320);
  expect(gallerySlideWidth(200)).toBe(240);
  expect(gallerySlideWidth(1400)).toBe(560);
  expect(galleryIndexAt(0, 334, 3)).toBe(0);
  expect(galleryIndexAt(500, 334, 3)).toBe(1);
  expect(galleryIndexAt(5000, 334, 3)).toBe(2);
  expect(galleryIndexAt(-20, 334, 3)).toBe(0);
  expect(galleryIndexAt(100, 0, 3)).toBe(0);
  expect(galleryWrap(3, 3)).toBe(0);
  expect(galleryWrap(-1, 3)).toBe(2);
  expect(galleryWrap(1, 0)).toBe(0);
});

it('slides photo by photo with the arrows and the dots, following the scroll', () => {
  const renderer = render();
  layout(renderer);
  // 400 px wide: 320 px photos, 14 px apart, so one step is 334 px.
  expect(byTestId(renderer, 'gallery-slide')).toHaveLength(3);
  expect(byTestId(renderer, 'gallery-dot')).toHaveLength(3);

  // The arrows go around: before the first photo comes the last one.
  act(() => byTestId(renderer, 'gallery-previous')[0].props.onPress());
  expect(scrollTo).toHaveBeenLastCalledWith({ x: 668, animated: true });
  act(() => byTestId(renderer, 'gallery-dot')[0].props.onPress());

  act(() => byTestId(renderer, 'gallery-next')[0].props.onPress());
  expect(scrollTo).toHaveBeenLastCalledWith({ x: 334, animated: true });
  expect(byTestId(renderer, 'gallery-dot')[1].props.accessibilityState).toEqual({
    selected: true,
  });

  // A swipe to the last photo: the dots follow, and the next arrow goes back to the first.
  act(() => {
    renderer.root
      .findByType(ScrollView as never)
      .props.onScroll({ nativeEvent: { contentOffset: { x: 668 } } });
  });
  expect(byTestId(renderer, 'gallery-dot')[2].props.accessibilityState).toEqual({
    selected: true,
  });
  act(() => byTestId(renderer, 'gallery-next')[0].props.onPress());
  expect(scrollTo).toHaveBeenLastCalledWith({ x: 0, animated: true });
  act(() => byTestId(renderer, 'gallery-dot')[2].props.onPress());

  act(() => byTestId(renderer, 'gallery-previous')[0].props.onPress());
  expect(scrollTo).toHaveBeenLastCalledWith({ x: 334, animated: true });
  act(() => byTestId(renderer, 'gallery-dot')[0].props.onPress());
  expect(scrollTo).toHaveBeenLastCalledWith({ x: 0, animated: true });

  expect(byTestId(renderer, 'gallery-dot')[2].props.accessibilityLabel).toBe('Foto 3 de 3');
  const alts = renderer.root
    .findAll((node) => node.props.accessibilityLabel && node.props.source)
    .map((node) => node.props.accessibilityLabel);
  expect(alts).toContain('Swing Golf Colombia');
});

it('keeps the photo in focus centered when the gallery width changes', () => {
  const renderer = render();
  layout(renderer);
  act(() => {
    renderer.root
      .findByType(ScrollView as never)
      .props.onScroll({ nativeEvent: { contentOffset: { x: 668 } } });
  });
  // Rotated or resized to 1000 px: 560 px photos, so the third one now sits at 2 × 574.
  layout(renderer, 1000);
  expect(scrollTo).toHaveBeenLastCalledWith({ x: 1148, animated: false });
  expect(byTestId(renderer, 'gallery-dot')[2].props.accessibilityState).toEqual({
    selected: true,
  });
});

it('zooms the photo in focus only when animations are on', () => {
  const animatedSlider = render();
  layout(animatedSlider);
  const zoomed = StyleSheet.flatten(byTestId(animatedSlider, 'gallery-slide')[0].props.style);
  expect(zoomed.transform).toBeDefined();

  const still = render({ animated: false });
  layout(still);
  const flat = StyleSheet.flatten(byTestId(still, 'gallery-slide')[0].props.style);
  expect(flat.transform).toBeUndefined();
  act(() => byTestId(still, 'gallery-next')[0].props.onPress());
  expect(scrollTo).toHaveBeenLastCalledWith({ x: 334, animated: false });
});

it('shows a single photo without arrows or dots, and nothing without photos', () => {
  const single = render({ images: images.slice(0, 1) });
  layout(single);
  expect(byTestId(single, 'gallery-slide')).toHaveLength(1);
  expect(byTestId(single, 'gallery-dot')).toHaveLength(0);
  expect(byTestId(single, 'gallery-next')).toHaveLength(0);
  expect(byTestId(single, 'gallery-play')).toHaveLength(0);
  wait(GALLERY_AUTOPLAY_MS * 2);
  expect(scrollTo).not.toHaveBeenCalledWith(expect.objectContaining({ animated: true }));

  const empty = render({ images: [] });
  expect(empty.toJSON()).toBeNull();
});

it('passes the photos on its own, going around, each one its full time', () => {
  const renderer = render();
  layout(renderer);
  expect(byTestId(renderer, 'gallery-play')[0].props.accessibilityLabel).toBe('Pausar la galería');
  expect(byTestId(renderer, 'gallery-dot-progress')).toHaveLength(1);

  wait(GALLERY_AUTOPLAY_MS - 1);
  expect(selectedDot(renderer)).toBe(0);
  wait(1);
  expect(scrollTo).toHaveBeenLastCalledWith({ x: 334, animated: true });
  expect(selectedDot(renderer)).toBe(1);

  // A dot picked by hand gets its full time before the next photo.
  wait(GALLERY_AUTOPLAY_MS - 1000);
  act(() => byTestId(renderer, 'gallery-dot')[2].props.onPress());
  wait(GALLERY_AUTOPLAY_MS - 1);
  expect(selectedDot(renderer)).toBe(2);
  // After the last photo comes the first one.
  wait(1);
  expect(scrollTo).toHaveBeenLastCalledWith({ x: 0, animated: true });
  expect(selectedDot(renderer)).toBe(0);
});

it('pauses with its button and while a mouse is over it', () => {
  const renderer = render();
  layout(renderer);
  act(() => byTestId(renderer, 'gallery-play')[0].props.onPress());
  expect(byTestId(renderer, 'gallery-play')[0].props.accessibilityLabel).toBe(
    'Reproducir la galería'
  );
  wait(GALLERY_AUTOPLAY_MS * 3);
  expect(selectedDot(renderer)).toBe(0);

  act(() => byTestId(renderer, 'gallery-play')[0].props.onPress());
  wait(GALLERY_AUTOPLAY_MS);
  expect(selectedDot(renderer)).toBe(1);

  const slider = () => renderer.root.findByProps({ testID: 'gallery-slider' });
  act(() => slider().props.onPointerEnter());
  wait(GALLERY_AUTOPLAY_MS * 3);
  expect(selectedDot(renderer)).toBe(1);
  act(() => slider().props.onPointerLeave());
  wait(GALLERY_AUTOPLAY_MS);
  expect(selectedDot(renderer)).toBe(2);
});

it('waits for play when animations are off, then passes the photos without sliding', () => {
  const renderer = render({ animated: false });
  layout(renderer);
  expect(byTestId(renderer, 'gallery-play')[0].props.accessibilityLabel).toBe(
    'Reproducir la galería'
  );
  wait(GALLERY_AUTOPLAY_MS * 2);
  expect(selectedDot(renderer)).toBe(0);

  act(() => byTestId(renderer, 'gallery-play')[0].props.onPress());
  wait(GALLERY_AUTOPLAY_MS);
  expect(scrollTo).toHaveBeenLastCalledWith({ x: 334, animated: false });
  expect(selectedDot(renderer)).toBe(1);
});
