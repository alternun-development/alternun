import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, View, type ImageSourcePropType } from 'react-native';
import { useRouter } from 'expo-router';
import { Image as ExpoImage } from 'expo-image';
import { ArrowRight, type LucideProps } from 'lucide-react-native';
import { useAppTranslation } from '../i18n/useAppTranslation';
import { useFullMotion } from '../common/useFullMotion';
import { createTypographyStyles } from '../theme/typography';
import { SCULPIN_FONT_FAMILY } from '../theme/fonts';
import type { EarnAirsCtaProps } from './EarnAirsCta.types';

const ArrowRightIcon = ArrowRight as React.FC<LucideProps>;

// Official Airs symbols (never redrawn): mint circle on dark screens, dark teal circle on light.
// The capsule takes the colour of the symbol's circle, so it condenses straight into it.
/* eslint-disable @typescript-eslint/no-var-requires */
const SYMBOL_MINT = require('../../assets/SVGs/asset-9simbolo-airs.svg') as ImageSourcePropType;
const SYMBOL_TEAL = require('../../assets/SVGs/asset-11simbolo-airs.svg') as ImageSourcePropType;
/* eslint-enable @typescript-eslint/no-var-requires */
const MINT = '#1ee6b4';
const DARK_TEAL = '#004646';

const HEIGHT = 56;
const RINGS = [0, 1, 2];
const SPARKS = Array.from({ length: 8 }, (_, index) => (index * Math.PI) / 4);

/**
 * Dashboard → explorer (Enterprises tab). A glass capsule that condenses into the Airs symbol on
 * hover or focus and blooms when pressed, then opens the explorer.
 */
export default function EarnAirsCta({
  balance,
  isLoading = false,
  isDark = true,
}: EarnAirsCtaProps): React.JSX.Element {
  const router = useRouter();
  const { t } = useAppTranslation('mobile');
  const fullMotion = useFullMotion();
  const isEmpty = !isLoading && balance === 0;
  const label = t('dashboard.earnCta.button');
  const capsuleColor = isDark ? MINT : DARK_TEAL;
  const inkColor = isDark ? DARK_TEAL : MINT;
  const muted = isDark ? 'rgba(232,232,255,0.72)' : '#475569';

  const [trackWidth, setTrackWidth] = useState(0);
  const collapse = useRef(new Animated.Value(0)).current;
  const bloom = useRef(new Animated.Value(0)).current;
  const sheen = useRef(new Animated.Value(0)).current;
  const hovered = useRef(false);
  const playing = useRef(false);

  const openExplorer = (): void =>
    router.push({ pathname: '/explore', params: { tab: 'enterprises' } });

  // Idle: a slow light sweep across the glass.
  useEffect(() => {
    if (!fullMotion) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sheen, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: false,
        }),
        Animated.delay(2800),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [fullMotion, sheen]);

  useEffect(
    () => () => {
      collapse.stopAnimation();
      bloom.stopAnimation();
    },
    [bloom, collapse]
  );

  const settle = (toSymbol: boolean): void => {
    hovered.current = toSymbol;
    if (!fullMotion || playing.current) return;
    Animated.timing(collapse, {
      toValue: toSymbol ? 1 : 0,
      duration: toSymbol ? 420 : 340,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false,
    }).start();
  };

  const handlePress = (): void => {
    if (!fullMotion) {
      openExplorer();
      return;
    }
    if (playing.current) return;
    playing.current = true;
    bloom.setValue(0);
    Animated.sequence([
      Animated.timing(collapse, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(bloom, {
        toValue: 1,
        duration: 560,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }),
    ]).start(({ finished }) => {
      playing.current = false;
      if (!finished) return;
      openExplorer();
      // Back to its resting shape behind the explorer, ready for the way back.
      bloom.setValue(0);
      collapse.setValue(hovered.current ? 1 : 0);
    });
  };

  const capsuleWidth =
    trackWidth > 0
      ? collapse.interpolate({ inputRange: [0, 1], outputRange: [trackWidth, HEIGHT] })
      : '100%';
  const labelOpacity = collapse.interpolate({
    inputRange: [0, 0.45],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const arrowShift = collapse.interpolate({ inputRange: [0, 0.45], outputRange: [0, 14] });
  const capsuleOpacity = collapse.interpolate({
    inputRange: [0.85, 1],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const symbolOpacity = collapse.interpolate({
    inputRange: [0.55, 0.95],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  // Uniform scale only: the symbol is never deformed or rotated.
  const symbolScale = Animated.multiply(
    collapse.interpolate({ inputRange: [0.55, 1], outputRange: [0.72, 1], extrapolate: 'clamp' }),
    bloom.interpolate({ inputRange: [0, 0.22, 1], outputRange: [1, 1.14, 1] })
  );
  const sheenShift = sheen.interpolate({
    inputRange: [0, 1],
    outputRange: [-120, Math.max(trackWidth, 320) + 40],
  });

  return (
    <View
      testID='dashboard-earn-airs'
      style={[
        styles.container,
        isEmpty && [
          styles.emptyCard,
          {
            backgroundColor: isDark ? 'rgba(30,230,180,0.07)' : 'rgba(0,70,70,0.05)',
            borderColor: isDark ? 'rgba(30,230,180,0.22)' : 'rgba(0,70,70,0.18)',
          },
        ],
      ]}
    >
      {isEmpty ? (
        <>
          <Text style={[styles.emptyTitle, { color: isDark ? '#dce5ff' : '#0f172a' }]}>
            {t('dashboard.earnCta.emptyTitle')}
          </Text>
          <Text style={[styles.text, { color: muted }]}>{t('dashboard.earnCta.emptyText')}</Text>
        </>
      ) : null}
      {/* The press area keeps its full size while the capsule condenses, so hover never flickers. */}
      <Pressable
        testID='dashboard-earn-airs-button'
        accessibilityRole='link'
        accessibilityLabel={label}
        onHoverIn={() => settle(true)}
        onHoverOut={() => settle(false)}
        onFocus={() => settle(true)}
        onBlur={() => settle(false)}
        onPress={handlePress}
        onLayout={(event) => setTrackWidth(Math.round(event.nativeEvent.layout.width))}
        style={styles.pressArea}
      >
        <View pointerEvents='none' style={styles.centered}>
          {RINGS.map((ring) => (
            <Animated.View
              key={`ring-${ring}`}
              style={[
                styles.ring,
                {
                  borderColor: capsuleColor,
                  opacity: bloom.interpolate({
                    inputRange: [0, ring * 0.12 + 0.01, 1],
                    outputRange: [0, 0.75 - ring * 0.18, 0],
                  }),
                  transform: [
                    {
                      scale: bloom.interpolate({
                        inputRange: [0, 1],
                        outputRange: [1, 2.1 + ring * 0.55],
                      }),
                    },
                  ],
                },
              ]}
            />
          ))}
          {SPARKS.map((angle) => {
            const distance = bloom.interpolate({ inputRange: [0, 1], outputRange: [0, HEIGHT] });
            return (
              <Animated.View
                key={`spark-${angle}`}
                style={[
                  styles.spark,
                  {
                    backgroundColor: capsuleColor,
                    opacity: bloom.interpolate({
                      inputRange: [0, 0.1, 1],
                      outputRange: [0, 1, 0],
                    }),
                    transform: [
                      { translateX: Animated.multiply(distance, Math.cos(angle)) },
                      { translateY: Animated.multiply(distance, Math.sin(angle)) },
                    ],
                  },
                ]}
              />
            );
          })}
        </View>

        <Animated.View
          style={[
            styles.capsule,
            { width: capsuleWidth, backgroundColor: capsuleColor, opacity: capsuleOpacity },
          ]}
        >
          {/* Glass: a soft top highlight and a light sweep. */}
          <View
            pointerEvents='none'
            style={[
              styles.glassHighlight,
              // White glints on the mint capsule; mint ones on the dark teal capsule.
              { backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(30,230,180,0.09)' },
            ]}
          />
          {fullMotion ? (
            <Animated.View
              pointerEvents='none'
              style={[
                styles.sheen,
                { transform: [{ translateX: sheenShift }, { rotate: '18deg' }] },
              ]}
            />
          ) : null}
          <Animated.View style={[styles.labelRow, { opacity: labelOpacity }]}>
            <Text numberOfLines={1} style={[styles.buttonText, { color: inkColor }]}>
              {label}
            </Text>
            <Animated.View style={{ transform: [{ translateX: arrowShift }] }}>
              <ArrowRightIcon size={18} color={inkColor} strokeWidth={2.4} />
            </Animated.View>
          </Animated.View>
        </Animated.View>

        <View pointerEvents='none' style={styles.centered}>
          <Animated.View style={{ opacity: symbolOpacity, transform: [{ scale: symbolScale }] }}>
            <ExpoImage
              testID='dashboard-earn-airs-symbol'
              source={isDark ? SYMBOL_MINT : SYMBOL_TEAL}
              style={styles.symbol}
              contentFit='contain'
            />
          </Animated.View>
        </View>
      </Pressable>
      {isEmpty ? null : (
        <Text style={[styles.text, styles.hint, { color: muted }]}>
          {t('dashboard.earnCta.hint')}
        </Text>
      )}
    </View>
  );
}

const styles = createTypographyStyles({
  container: {
    marginHorizontal: 12,
    marginBottom: 12,
    gap: 8,
    // The bloom reaches over its neighbours.
    zIndex: 2,
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
  },
  emptyTitle: {
    fontFamily: `${SCULPIN_FONT_FAMILY}-Bold`,
    fontSize: 17,
  },
  text: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  hint: {
    textAlign: 'center',
  },
  pressArea: {
    height: HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centered: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: HEIGHT,
    height: HEIGHT,
    borderRadius: HEIGHT / 2,
    borderWidth: 2,
  },
  spark: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  capsule: {
    height: HEIGHT,
    borderRadius: HEIGHT / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glassHighlight: {
    position: 'absolute',
    top: 3,
    left: 22,
    right: 22,
    height: HEIGHT * 0.34,
    borderRadius: HEIGHT,
  },
  sheen: {
    position: 'absolute',
    top: -24,
    bottom: -24,
    left: 0,
    width: 46,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
  },
  buttonText: {
    fontFamily: `${SCULPIN_FONT_FAMILY}-Bold`,
    fontSize: 16,
  },
  symbol: {
    width: HEIGHT,
    height: HEIGHT,
  },
});
