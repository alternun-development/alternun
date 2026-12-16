import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { ArrowRight, Search, type LucideProps } from 'lucide-react-native';
import { useFullMotion } from '../common/useFullMotion';
import { SCULPIN_FONT_FAMILY } from '../theme/fonts';
import type { HeroDiscoverButtonProps } from './HeroDiscoverButton.types';

const SearchIcon = Search as React.FC<LucideProps>;
const ArrowRightIcon = ArrowRight as React.FC<LucideProps>;

const MINT = '#1de4b4';
const LABEL_GAP = 10;
// Wider than the label in any language; the shell clips it, so it never shows or overflows.
const CONTENT_WIDTH = 360;

/**
 * Hero "Discover": a small glass circle with a magnifier under the two main actions. Hover or
 * focus opens it into a pill with the label; a tap opens it first, then goes to /discover.
 */
export default function HeroDiscoverButton({
  label,
  onPress,
  isDark,
  size,
  fontSize,
}: HeroDiscoverButtonProps): React.JSX.Element {
  const fullMotion = useFullMotion();
  const expand = useRef(new Animated.Value(0)).current;
  const halo = useRef(new Animated.Value(0)).current;
  const engaged = useRef(false);
  const opening = useRef(false);
  const [labelWidth, setLabelWidth] = useState(0);

  const iconSize = Math.round(size * 0.4);
  const inset = (size - iconSize) / 2;
  const accent = isDark ? MINT : '#0d9488';
  const textColor = isDark ? 'rgba(255,255,255,0.96)' : '#073f45';

  // A soft ring that keeps inviting a look while the button is closed.
  useEffect(() => {
    if (!fullMotion) {
      halo.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(halo, {
          toValue: 1,
          duration: 1800,
          easing: Easing.out(Easing.quad),
          useNativeDriver: false,
        }),
        Animated.delay(900),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [fullMotion, halo]);

  const animateTo = (value: number, done?: () => void): void => {
    if (!fullMotion) {
      expand.setValue(value);
      done?.();
      return;
    }
    Animated.timing(expand, {
      toValue: value,
      duration: value === 1 ? 260 : 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(() => done?.());
  };

  const settle = (open: boolean): void => {
    engaged.current = open;
    if (!opening.current) animateTo(open ? 1 : 0);
  };

  const handlePress = (): void => {
    if (opening.current) return;
    // Already open (hover or focus) or no motion: go right away.
    if (!fullMotion || engaged.current) {
      onPress();
      return;
    }
    opening.current = true;
    animateTo(1, () => {
      opening.current = false;
      onPress();
      if (!engaged.current) expand.setValue(0);
    });
  };

  const closed = expand.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });

  return (
    <Pressable
      testID='hero-discover-button'
      accessibilityRole='button'
      accessibilityLabel={label}
      onPress={handlePress}
      onHoverIn={() => settle(true)}
      onHoverOut={() => settle(false)}
      onFocus={() => settle(true)}
      onBlur={() => settle(false)}
      style={({ pressed }) => [
        styles.root,
        { height: size, transform: [{ scale: pressed ? 0.97 : 1 }] },
      ]}
    >
      <Animated.View
        pointerEvents='none'
        style={[
          styles.halo,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: accent,
            opacity: Animated.multiply(
              halo.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
              closed
            ),
            transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.shell,
          {
            height: size,
            borderRadius: size / 2,
            borderColor: isDark ? 'rgba(30,228,180,0.55)' : 'rgba(13,148,136,0.45)',
            width: expand.interpolate({
              inputRange: [0, 1],
              outputRange: [size, size + LABEL_GAP + labelWidth],
            }),
          },
        ]}
      >
        <BlurView
          intensity={isDark ? 60 : 50}
          tint={isDark ? 'dark' : 'light'}
          style={styles.fill}
        />
        <View
          style={[
            styles.fill,
            { backgroundColor: isDark ? 'rgba(11,90,95,0.32)' : 'rgba(255,255,255,0.3)' },
          ]}
        />
        <Animated.View
          style={[
            styles.fill,
            {
              backgroundColor: accent,
              opacity: expand.interpolate({ inputRange: [0, 1], outputRange: [0.06, 0.2] }),
            },
          ]}
        />
        <View style={[styles.content, { height: size, paddingLeft: inset }]}>
          <Animated.View
            style={{
              transform: [
                {
                  rotate: expand.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', '-12deg'],
                  }),
                },
              ],
            }}
          >
            <SearchIcon size={iconSize} color={accent} strokeWidth={2.4} />
          </Animated.View>
          <Animated.View
            onLayout={(event) => setLabelWidth(Math.ceil(event.nativeEvent.layout.width))}
            style={[
              styles.label,
              {
                marginLeft: LABEL_GAP,
                opacity: expand.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, 0, 1] }),
                transform: [
                  { translateX: expand.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) },
                ],
              },
            ]}
          >
            <Text numberOfLines={1} style={[styles.labelText, { color: textColor, fontSize }]}>
              {label}
            </Text>
            <ArrowRightIcon size={Math.round(fontSize * 0.95)} color={accent} strokeWidth={2.4} />
          </Animated.View>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    alignSelf: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderWidth: 1.5,
  },
  shell: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  fill: {
    ...StyleSheet.absoluteFillObject,
  },
  content: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: CONTENT_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
  },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  labelText: {
    fontFamily: `${SCULPIN_FONT_FAMILY}-Bold`,
    letterSpacing: 0.15,
  },
});
