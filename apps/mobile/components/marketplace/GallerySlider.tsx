import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewStyle,
} from 'react-native';
import { ChevronLeft, ChevronRight, Pause, Play, type LucideProps } from 'lucide-react-native';
import type { GallerySliderProps } from './GallerySlider.types';
import ProgressiveImage from '../common/ProgressiveImage';

const ChevronLeftIcon = ChevronLeft as React.FC<LucideProps>;
const ChevronRightIcon = ChevronRight as React.FC<LucideProps>;
const PauseIcon = Pause as React.FC<LucideProps>;
const PlayIcon = Play as React.FC<LucideProps>;

/** How long each photo stays in focus while the photos pass on their own. */
export const GALLERY_AUTOPLAY_MS = 5000;

const GAP = 14;
const MIN_SLIDE = 240;
const MAX_SLIDE = 560;
/** Width-to-height ratio of a slide. */
const ASPECT = 1.6;

// The web has no snapToInterval: CSS scroll snapping centers each photo instead.
const WEB_SNAP_TRACK =
  Platform.OS === 'web' ? ({ scrollSnapType: 'x mandatory' } as ViewStyle) : null;
const WEB_SNAP_SLIDE = Platform.OS === 'web' ? ({ scrollSnapAlign: 'center' } as ViewStyle) : null;

/** The width of a photo for a given gallery width: most of it, so the neighbors peek in. */
export function gallerySlideWidth(containerWidth: number): number {
  return Math.round(Math.min(MAX_SLIDE, Math.max(MIN_SLIDE, containerWidth * 0.8)));
}

/** The photo in focus for a scroll offset, kept within the gallery. */
export function galleryIndexAt(offsetX: number, step: number, total: number): number {
  if (step <= 0 || total <= 0) return 0;
  return Math.min(total - 1, Math.max(0, Math.round(offsetX / step)));
}

/** A photo index wrapped around both ends: after the last comes the first, and back. */
export function galleryWrap(index: number, total: number): number {
  return total <= 0 ? 0 : ((index % total) + total) % total;
}

/**
 * A photo gallery that slides left and right: one photo in focus at the center with its neighbors
 * peeking in, snapping photo by photo on swipe or trackpad, arrows for a mouse, and dots that
 * follow the scroll and jump to a photo. The photos pass on their own, wrapping around, with the
 * active dot filling up until the next one; a button pauses them, and so does a mouse over them.
 */
export function GallerySlider({
  images,
  fallbackAlt,
  colors,
  animated = true,
  labels,
}: GallerySliderProps): React.JSX.Element | null {
  const scrollRef = useRef<ScrollView>(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState(0);
  // The person's own play or pause; until then the photos pass on their own unless animations are
  // off (that preference can arrive after the first render, so it is not frozen at mount).
  const [playChoice, setPlayChoice] = useState<boolean | null>(null);
  const [hovered, setHovered] = useState(false);
  // How far the active dot has filled up towards the next photo, from 0 to 1.
  const progress = useRef(new Animated.Value(1)).current;
  const total = images.length;
  const slideWidth = gallerySlideWidth(width);
  const step = slideWidth + GAP;
  const inset = Math.max(0, (width - slideWidth) / 2);
  const playing = playChoice ?? animated;
  const running = playing && !hovered && total > 1 && width > 0;
  // The photo in focus, read when the geometry changes without re-running on every swipe.
  const activeRef = useRef(0);
  activeRef.current = active;

  const goTo = (index: number): void => {
    const target = galleryWrap(index, total);
    scrollRef.current?.scrollTo({ x: target * step, animated });
    setActive(target);
  };

  // A new width (rotating the phone, resizing the window) changes every offset: keep the photo
  // in focus centered.
  useEffect(() => {
    if (width <= 0) return;
    const offset = activeRef.current * step;
    scrollRef.current?.scrollTo({ x: offset, animated: false });
    scrollX.setValue(offset);
  }, [width, step, scrollX]);

  // The photos pass on their own. Every new photo in focus (by the timer, an arrow, a dot or a
  // swipe) gets its full time again, and the active dot fills up meanwhile.
  useEffect(() => {
    if (!running) {
      progress.setValue(1);
      return undefined;
    }
    progress.setValue(animated ? 0 : 1);
    const fill = animated
      ? Animated.timing(progress, {
          toValue: 1,
          duration: GALLERY_AUTOPLAY_MS,
          easing: Easing.linear,
          useNativeDriver: false,
        })
      : null;
    fill?.start();
    const timer = setTimeout(() => goTo(active + 1), GALLERY_AUTOPLAY_MS);
    return () => {
      clearTimeout(timer);
      fill?.stop();
    };
    // `goTo` is rebuilt on every render; what it reads is listed here instead.
  }, [running, active, step, total, animated, progress]);

  if (total === 0) return null;
  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
    useNativeDriver: false,
    listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      setActive(galleryIndexAt(event.nativeEvent.contentOffset.x, step, total));
    },
  });

  return (
    <View
      testID='gallery-slider'
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      {width > 0 ? (
        <View>
          <Animated.ScrollView
            ref={scrollRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            decelerationRate='fast'
            snapToInterval={step}
            snapToAlignment='start'
            scrollEventThrottle={16}
            onScroll={onScroll}
            style={WEB_SNAP_TRACK}
            contentContainerStyle={{ paddingHorizontal: inset, gap: GAP }}
          >
            {images.map((image, index) => {
              const range = [(index - 1) * step, index * step, (index + 1) * step];
              const focus = animated
                ? {
                    opacity: scrollX.interpolate({
                      inputRange: range,
                      outputRange: [0.6, 1, 0.6],
                      extrapolate: 'clamp',
                    }),
                    transform: [
                      {
                        scale: scrollX.interpolate({
                          inputRange: range,
                          outputRange: [0.9, 1, 0.9],
                          extrapolate: 'clamp',
                        }),
                      },
                    ],
                  }
                : null;
              return (
                <Animated.View
                  key={`${index}-${image.url}`}
                  testID='gallery-slide'
                  style={[
                    styles.slide,
                    { width: slideWidth, height: slideWidth / ASPECT },
                    WEB_SNAP_SLIDE,
                    focus,
                  ]}
                >
                  <ProgressiveImage
                    source={{ uri: image.url }}
                    blurhash={image.blurhash}
                    accessibilityLabel={image.altText || fallbackAlt}
                    style={styles.image}
                    contentFit='cover'
                  />
                </Animated.View>
              );
            })}
          </Animated.ScrollView>
          {total > 1 ? (
            <Pressable
              testID='gallery-previous'
              accessibilityRole='button'
              accessibilityLabel={labels.previous}
              onPress={() => goTo(active - 1)}
              style={[styles.arrow, { left: Math.max(8, inset - 22) }]}
            >
              <ChevronLeftIcon size={22} color='#ffffff' />
            </Pressable>
          ) : null}
          {total > 1 ? (
            <Pressable
              testID='gallery-next'
              accessibilityRole='button'
              accessibilityLabel={labels.next}
              onPress={() => goTo(active + 1)}
              style={[styles.arrow, { right: Math.max(8, inset - 22) }]}
            >
              <ChevronRightIcon size={22} color='#ffffff' />
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {total > 1 ? (
        <View style={styles.dots}>
          <Pressable
            testID='gallery-play'
            accessibilityRole='button'
            accessibilityLabel={playing ? labels.pause : labels.play}
            onPress={() => setPlayChoice(!playing)}
            hitSlop={8}
            style={[styles.toggle, { borderColor: colors.muted }]}
          >
            {playing ? (
              <PauseIcon size={14} color={colors.accent} />
            ) : (
              <PlayIcon size={14} color={colors.accent} />
            )}
          </Pressable>
          {images.map((image, index) => (
            <Pressable
              key={`dot-${index}-${image.url}`}
              testID='gallery-dot'
              accessibilityRole='button'
              accessibilityLabel={labels.photo(index + 1, total)}
              accessibilityState={{ selected: index === active }}
              onPress={() => goTo(index)}
              hitSlop={8}
              style={[
                styles.dot,
                index === active ? styles.dotActive : null,
                { backgroundColor: colors.muted },
              ]}
            >
              {index === active ? (
                <Animated.View
                  testID='gallery-dot-progress'
                  style={[
                    styles.dotFill,
                    {
                      backgroundColor: colors.accent,
                      width: progress.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0%', '100%'],
                      }),
                    },
                  ]}
                />
              ) : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  slide: { borderRadius: 20, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  arrow: {
    position: 'absolute',
    top: '50%',
    marginTop: -22,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(5,16,13,0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
  },
  dot: { width: 8, height: 8, borderRadius: 4, overflow: 'hidden' },
  dotActive: { width: 20 },
  dotFill: { height: '100%', borderRadius: 4 },
  toggle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
});
