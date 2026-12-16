import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Settings, type LucideProps } from 'lucide-react-native';
import AirsIntroSettingsMenu from '../onboarding/AirsIntroSettingsMenu';
import { useAppTranslation } from '../i18n/useAppTranslation';
import { createShadowStyle } from '../theme/deprecatedStylesHelper';
import { SCULPIN_FONT_FAMILY } from '../theme/fonts';
import type { PublicHeaderActionsProps } from './PublicHeaderActions.types';

const SettingsIcon = Settings as React.FC<LucideProps>;

/**
 * Sign-in pill and settings button of the public landing header (same look), with the same
 * theme / language / more-settings menu, for public pages outside the landing.
 */
export default function PublicHeaderActions({
  isDark,
  primaryLabel,
  onPrimary,
  onOpenSettings,
  compact = false,
  primaryTestID,
}: PublicHeaderActionsProps): React.JSX.Element {
  const { t } = useAppTranslation('mobile');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(menuAnim, {
      toValue: menuOpen ? 1 : 0,
      duration: 190,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [menuAnim, menuOpen]);

  const palette = isDark
    ? {
        contentCard: '#0d0d1f',
        contentBorder: 'rgba(255,255,255,0.1)',
        textPrimary: '#e8e8ff',
        accent: '#1ccba1',
        mutedButtonBg: 'rgba(255,255,255,0.03)',
      }
    : {
        contentCard: '#ffffff',
        contentBorder: 'rgba(15,23,42,0.12)',
        textPrimary: '#0f172a',
        accent: '#0f766e',
        mutedButtonBg: 'rgba(15,23,42,0.03)',
      };

  return (
    <View style={styles.cluster}>
      <Pressable
        testID={primaryTestID}
        accessibilityRole='link'
        onPress={() => {
          setMenuOpen(false);
          onPrimary();
        }}
        style={({ hovered, pressed }) => [
          styles.cta,
          compact && styles.ctaCompact,
          { backgroundColor: hovered ? '#38e9bf' : '#1ee6b5', opacity: pressed ? 0.92 : 1 },
        ]}
      >
        <Text numberOfLines={1} style={[styles.ctaText, compact && styles.ctaTextCompact]}>
          {primaryLabel}
        </Text>
      </Pressable>

      <View style={styles.settingsWrap}>
        <Pressable
          testID='public-header-settings'
          accessibilityRole='button'
          accessibilityLabel={t('labels.settings')}
          accessibilityState={{ expanded: menuOpen }}
          onPress={() => setMenuOpen((open) => !open)}
          style={({ hovered, pressed }) => [
            styles.settingsButton,
            {
              backgroundColor: isDark
                ? hovered
                  ? 'rgba(5, 16, 18, 0.82)'
                  : 'rgba(5, 16, 18, 0.72)'
                : hovered
                ? 'rgba(7,76,81,0.96)'
                : 'rgba(11,90,95,0.92)',
              borderColor: isDark ? 'rgba(30,230,181,0.28)' : 'transparent',
              opacity: pressed ? 0.9 : 1,
            },
          ]}
        >
          <SettingsIcon size={17} color='#f7fffd' strokeWidth={2.1} />
        </Pressable>

        {menuOpen ? (
          <Animated.View
            testID='public-header-settings-menu'
            style={[
              styles.menu,
              {
                backgroundColor: palette.contentCard,
                borderColor: palette.contentBorder,
                opacity: menuAnim,
                transform: [
                  { scale: menuAnim.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
                  {
                    translateY: menuAnim.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }),
                  },
                ],
              },
            ]}
          >
            <AirsIntroSettingsMenu
              palette={palette}
              onOpenSettings={
                onOpenSettings
                  ? (): void => {
                      setMenuOpen(false);
                      onOpenSettings();
                    }
                  : undefined
              }
            />
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  cta: {
    minHeight: 42,
    paddingHorizontal: 20,
    paddingVertical: 9,
    borderRadius: 999,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 1,
  },
  ctaCompact: {
    minHeight: 38,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  ctaText: {
    color: '#07333b',
    fontFamily: `${SCULPIN_FONT_FAMILY}-Bold`,
    fontSize: 14,
    letterSpacing: 0.2,
  },
  ctaTextCompact: {
    fontSize: 13,
  },
  settingsWrap: {
    position: 'relative',
    zIndex: 4,
  },
  settingsButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 21,
    borderWidth: 1,
    ...createShadowStyle({
      color: '#000',
      offsetX: 0,
      offsetY: 6,
      opacity: 0.14,
      radius: 12,
      elevation: 5,
    }),
  },
  menu: {
    position: 'absolute',
    top: 50,
    right: 0,
    width: 200,
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    gap: 8,
    ...createShadowStyle({
      color: '#000',
      offsetX: 0,
      offsetY: 14,
      opacity: 0.22,
      radius: 18,
      elevation: 8,
    }),
  },
});
