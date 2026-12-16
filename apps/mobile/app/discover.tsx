import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image as ExpoImage } from 'expo-image';
import { useAuth } from '../components/auth/AppAuthProvider';
import AppInfoFooter from '../components/common/AppInfoFooter';
import PublicHeaderActions from '../components/common/PublicHeaderActions';
import DiscoverBrowser from '../components/discover/DiscoverBrowser';
import { isDiscoverFilter } from '../components/discover/discoverCatalog';
import { useAppTranslation } from '../components/i18n/useAppTranslation';
import { useAppPreferences } from '../components/settings/AppPreferencesProvider';
import { SCULPIN_FONT_FAMILY } from '../components/theme/fonts';
import { getContentGutter } from '../utils/layout';

/* eslint-disable @typescript-eslint/no-var-requires */
const LOGO_DARK = require('../assets/SVGs/AIRS-logo-dark.svg') as number;
const LOGO_LIGHT = require('../assets/SVGs/AIRS-logo-light.svg') as number;
/* eslint-enable @typescript-eslint/no-var-requires */

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Public discovery page: search the published projects and enterprises where actions earn Airs,
 * without an account. `/discover?q=<search>&kind=project|enterprise` opens a search directly.
 */
export default function DiscoverScreen(): React.JSX.Element {
  const { themeMode } = useAppPreferences();
  const { user } = useAuth();
  const { t } = useAppTranslation('mobile');
  const router = useRouter();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ q?: string | string[]; kind?: string | string[] }>();
  const kind = firstParam(params.kind);
  const isDark = themeMode === 'dark';
  const gutter = Math.max(getContentGutter(width), 20);
  const isPhone = width < 480;

  const accent = isDark ? '#1de4b4' : '#0d9488';
  const ink = isDark ? '#04241c' : '#ffffff';
  const text = isDark ? '#dce5ff' : '#0f172a';
  const muted = isDark ? 'rgba(220,229,255,0.7)' : '#475569';
  const signUp = (): void => router.push({ pathname: '/auth', params: { next: '/discover' } });

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: isDark ? '#060b11' : '#f6f8fc' }]}
      edges={['top', 'left', 'right']}
    >
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scroll}>
        <View style={[styles.inner, { paddingHorizontal: gutter }]}>
          <View style={styles.header}>
            <Pressable
              testID='discover-home'
              accessibilityRole='link'
              accessibilityLabel={t('discover.page.home')}
              onPress={() => router.replace('/')}
            >
              <ExpoImage
                source={isDark ? LOGO_DARK : LOGO_LIGHT}
                style={styles.logo}
                contentFit='contain'
              />
            </Pressable>
            <PublicHeaderActions
              isDark={isDark}
              compact={isPhone}
              primaryTestID={user ? 'discover-dashboard' : 'discover-signup'}
              primaryLabel={
                user
                  ? t('discover.page.dashboard')
                  : isPhone
                  ? t('labels.signIn')
                  : t('landing.nav.signInCta')
              }
              onPrimary={user ? () => router.replace('/') : signUp}
              onOpenSettings={() => router.push('/settings')}
            />
          </View>

          <View style={styles.hero}>
            <Text accessibilityRole='header' style={[styles.title, { color: text }]}>
              {t('discover.title')}
            </Text>
            <Text style={[styles.subtitle, { color: muted }]}>{t('discover.subtitle')}</Text>
          </View>

          <DiscoverBrowser
            isDark={isDark}
            initialQuery={firstParam(params.q) ?? ''}
            initialFilter={isDiscoverFilter(kind) ? kind : 'all'}
          />

          {user ? null : (
            <View
              testID='discover-signup-card'
              style={[
                styles.signUpCard,
                {
                  backgroundColor: isDark ? 'rgba(30,230,180,0.08)' : 'rgba(13,148,136,0.07)',
                  borderColor: isDark ? 'rgba(30,230,180,0.24)' : 'rgba(13,148,136,0.22)',
                },
              ]}
            >
              <Text style={[styles.signUpText, { color: text }]}>
                {t('explorer.signUpBanner.text')}
              </Text>
              <Pressable
                testID='discover-signup-bottom'
                accessibilityRole='link'
                onPress={signUp}
                style={({ pressed }) => [
                  styles.headerButton,
                  { backgroundColor: accent, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Text style={[styles.headerButtonText, { color: ink }]}>
                  {t('explorer.signUpBanner.cta')}
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </ScrollView>
      {/* Outside the scroll, like the app shell: the footer stays at the bottom. */}
      <View style={styles.footer}>
        <AppInfoFooter containerStyle={{ marginTop: 0 }} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingBottom: 28,
  },
  footer: {
    // Let content show through the footer's rounded, transparent top corners.
    marginTop: -20,
    backgroundColor: 'transparent',
  },
  inner: {
    // Full width: getContentGutter already centres the content within CONTENT_MAX_WIDTH.
    flex: 1,
    width: '100%',
    gap: 28,
    paddingTop: 18,
    paddingBottom: 48,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    // Above the hero and results, so the settings menu opens over them.
    zIndex: 10,
  },
  logo: {
    // AIRS-logo viewBox is 526.73 × 183.4.
    width: 115,
    height: 40,
  },
  headerButton: {
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  headerButtonText: {
    fontSize: 14,
    fontWeight: '800',
  },
  hero: {
    gap: 10,
    paddingTop: 12,
  },
  title: {
    fontFamily: `${SCULPIN_FONT_FAMILY}-Bold`,
    fontSize: 34,
    lineHeight: 40,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 24,
    maxWidth: 720,
  },
  signUpCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14,
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
  },
  signUpText: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '600',
  },
});
