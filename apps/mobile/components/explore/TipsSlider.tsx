import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react-native';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import type { TipsSliderProps } from './types';

/** Next index of an endless carousel (wraps both ways). */
export function wrapIndex(index: number, length: number): number {
  return length === 0 ? 0 : ((index % length) + length) % length;
}

/** Endless, auto-advancing carousel of tips and calls to action. */
export function TipsSlider({
  tips,
  palette,
  t,
  intervalMs = 5200,
}: TipsSliderProps): React.JSX.Element | null {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;

  // Swap the tip at once and fade it in from a visible floor. Fading the old tip fully out first
  // left an empty green block with only its dots for part of every cycle (testnet review, 05).
  const go = (step: number): void => {
    setIndex((current) => wrapIndex(current + step, tips.length));
    fade.setValue(0.4);
    Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: true }).start();
  };

  // A dot jumps to its tip: the ones on the left go back, the ones on the right go forward.
  const goTo = (target: number): void => {
    const step = target - wrapIndex(index, tips.length);
    if (step !== 0) go(step);
  };

  useEffect(() => {
    if (!intervalMs || paused || tips.length < 2) return undefined;
    const timer = setInterval(() => go(1), intervalMs);
    return () => clearInterval(timer);
    // `go` only reads stable refs and setters, so it is left out of the dependencies. The timer
    // restarts on every change, so a tip picked from the dots stays its full time.
  }, [intervalMs, paused, tips.length, index]);

  if (tips.length === 0) return null;
  const tip = tips[wrapIndex(index, tips.length)];
  const Icon = tip.icon;

  return (
    <View
      testID='explorer-tips'
      accessibilityLabel={t('explorer.tips.label')}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      style={[styles.slider, { backgroundColor: palette.fill }]}
    >
      <Animated.View testID={`explorer-tip-${tip.key}`} style={[styles.tip, { opacity: fade }]}>
        <Icon size={24} color='#1ee6b5' />
        <View style={styles.copy}>
          <Text style={styles.title}>{tip.title}</Text>
          <Text style={styles.text}>{tip.text}</Text>
          {tip.action ? (
            <Pressable
              testID={`explorer-tip-${tip.key}-action`}
              accessibilityRole='button'
              onPress={tip.action.onPress}
              style={styles.action}
            >
              <Text style={styles.actionText}>{tip.action.label}</Text>
              <ArrowUpRight size={14} color='#1ee6b5' strokeWidth={2.4} />
            </Pressable>
          ) : null}
        </View>
      </Animated.View>
      {/* Centered dots, each one a way to that tip (the arrows were redundant with them). */}
      <View accessibilityRole='tablist' style={styles.dots}>
        {tips.map((item, dot) => {
          const selected = dot === wrapIndex(index, tips.length);
          return (
            <Pressable
              key={item.key}
              testID={`explorer-tips-dot-${item.key}`}
              accessibilityRole='tab'
              accessibilityState={{ selected }}
              accessibilityLabel={t('explorer.tips.goTo', {
                index: dot + 1,
                total: tips.length,
              })}
              hitSlop={8}
              onPress={() => goTo(dot)}
              style={styles.dotTarget}
            >
              <View style={[styles.dot, selected && styles.dotActive]} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slider: { borderRadius: 22, padding: 18, gap: 14, overflow: 'hidden' },
  tip: { flexDirection: 'row', alignItems: 'flex-start', gap: 13, minHeight: 74 },
  copy: { flex: 1, gap: 4 },
  title: { color: '#effff6', fontSize: 15, fontWeight: '800' },
  text: { color: 'rgba(239,255,246,0.72)', fontSize: 13, lineHeight: 19 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  actionText: { color: '#1ee6b5', fontSize: 13, fontWeight: '900' },
  dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 },
  dotTarget: { paddingHorizontal: 3, paddingVertical: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(239,255,246,0.28)' },
  dotActive: { width: 18, backgroundColor: '#1ee6b5' },
});
