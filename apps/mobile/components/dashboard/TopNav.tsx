import TierAvatarBorder from '../profile/TierAvatarBorder';
import { getContentGutter } from '../../utils/layout';
import { resolveTier, tierSpecOf } from '@alternun/ui';
import { useAirsDashboardSnapshot } from './AirsDashboardProvider';
import { useAuth } from '../auth/AppAuthProvider';
import { getLocaleLabel } from '@alternun/i18n';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { createShadowStyle } from '../theme/deprecatedStylesHelper';
import { BlurView as BlurViewRaw } from 'expo-blur';
import { Image as ExpoImageRaw } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';

const BlurView = BlurViewRaw as unknown as React.FC<React.ComponentProps<typeof BlurViewRaw>>;
import {
  Bell,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Settings,
  LogOut,
  Languages,
  Moon,
  Sun,
  LogIn,
  Zap,
  Menu,
  X,
  type LucideProps,
} from 'lucide-react-native';
import AirsBrandMark from '../branding/AirsBrandMark';
import UserAvatar from '../avatar/UserAvatar';
import { useUserAvatarState } from '../../utils/userAvatar';
import { useAppTranslation } from '../i18n/useAppTranslation';
import type { AppLanguage, MotionLevel, ThemeMode } from '../settings/AppPreferencesProvider';
import NotificationDropdown, { type NotificationItem } from './NotificationDropdown';
import AnimatedCollapsibleContent from '../common/AnimatedCollapsibleContent';
import { getFirstName } from './userDisplayName';
import { NAV_SECTIONS, type NavSection } from './navSections';
import { ANEK_EXPANDED_FAMILY } from '../theme/fonts';

// eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-unsafe-assignment
const AIRS_LOGO_DARK = require('../../assets/SVGs/AIRS-logo-dark.svg') as number;
// eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-unsafe-assignment
const AIRS_LOGO_LIGHT = require('../../assets/SVGs/AIRS-logo-light.svg') as number;

// ── JSX-safe casts ────────────────────────────────────────────────────────────
const ExpoImage = ExpoImageRaw as unknown as React.FC<React.ComponentProps<typeof ExpoImageRaw>>;
const ChevronDownIcon = ChevronDown as React.FC<LucideProps>;
const ChevronRightIcon = ChevronRight as React.FC<LucideProps>;
const SettingsIcon = Settings as React.FC<LucideProps>;
const LogOutIcon = LogOut as React.FC<LucideProps>;
const LanguagesIcon = Languages as React.FC<LucideProps>;
const LogInIcon = LogIn as React.FC<LucideProps>;
const BellIcon = Bell as React.FC<LucideProps>;

/**
 * One scale per breakpoint: the profile pill is as tall as the round Airs mark of the logo
 * (the logo SVG is 526.73 x 183.4), and its round controls share one diameter.
 */
const NAV_SCALE = {
  desktop: {
    logoWidth: 180,
    logoHeight: 63,
    navPadding: 16,
    pill: 62,
    circle: 50,
    icon: 20,
    chevron: 22,
    initials: 17,
    name: 15,
    nameLine: 18,
    score: 12,
    scoreLine: 15,
  },
  mobile: {
    logoWidth: 103,
    logoHeight: 36,
    navPadding: 8,
    pill: 36,
    circle: 28,
    icon: 14,
    chevron: 16,
    initials: 12,
    name: 12,
    nameLine: 14,
    score: 9.5,
    scoreLine: 12,
  },
} as const;
const ChevronUpIcon = ChevronUp as React.FC<LucideProps>;
const MoonIcon = Moon as React.FC<LucideProps>;
const SunIcon = Sun as React.FC<LucideProps>;
const ZapIcon = Zap as React.FC<LucideProps>;
const MenuIcon = Menu as React.FC<LucideProps>;
const CloseIcon = X as React.FC<LucideProps>;
const EMPTY_NOTIFICATIONS: NotificationItem[] = [];

// ── Props ─────────────────────────────────────────────────────────────────────
interface TopNavProps {
  signedIn: boolean;
  walletConnected: boolean;
  walletAddress: string;
  themeMode: ThemeMode;
  language: AppLanguage;
  motionLevel?: MotionLevel;
  authMethodLabel?: string;
  userDisplayName?: string;
  userEmail?: string;
  notifications?: NotificationItem[];
  activeSection?: string;
  onSignIn: () => void;
  onConnectWallet: () => void;
  onToggleTheme: () => void;
  onCycleLanguage: () => void;
  onCycleMotionLevel?: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onSignOut: () => void;
  onNavigate?: (sectionKey: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onDismissNotification?: (id: string) => void;
  onNavigateToNotifications?: () => void;
}

function getInitials(name?: string): string {
  if (!name?.trim()) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`.toUpperCase();
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function TopNav({
  signedIn,
  walletConnected: _walletConnected,
  walletAddress: _walletAddress,
  themeMode,
  language,
  motionLevel,
  authMethodLabel: _authMethodLabel,
  userDisplayName,
  userEmail,
  notifications = EMPTY_NOTIFICATIONS,
  activeSection = 'dashboard',
  onSignIn,
  onConnectWallet: _onConnectWallet,
  onToggleTheme,
  onCycleLanguage,
  onCycleMotionLevel,
  onOpenProfile,
  onOpenSettings,
  onSignOut,
  onNavigate,
  onMarkAllNotificationsRead,
  onDismissNotification,
  onNavigateToNotifications,
}: TopNavProps): React.JSX.Element {
  const { loading: authLoading } = useAuth();
  const { snapshot, error: balanceError } = useAirsDashboardSnapshot();
  const airsScore = signedIn ? snapshot?.balanceAIRS ?? null : null;
  const badgeLoading = authLoading || (signedIn && airsScore == null && !balanceError);
  const [menuVisible, setMenuVisible] = useState(false);
  const [notifVisible, setNotifVisible] = useState(false);
  const [settingsExpanded, setSettingsExpanded] = useState(true);
  const [dropdownAnimated] = useState(() => new Animated.Value(0));
  const [notifAnimated] = useState(() => new Animated.Value(0));
  const [badgePulseAnimated] = useState(() => new Animated.Value(1));

  const { t } = useAppTranslation('mobile');
  const { width, height } = useWindowDimensions();
  const isDark = themeMode === 'dark';
  const isMobile = width < 720;
  const isExtraSmall = width < 360;

  const brandMarkFill = isDark ? '#1ee6b5' : '#0b5a5f';
  const brandMarkCutout = isDark ? '#03292f' : '#d9fff4';
  const scale = isMobile ? NAV_SCALE.mobile : NAV_SCALE.desktop;
  // Room left between the circles and the pill edge (the pill has a 1px border).
  const pillInset = (scale.pill - scale.circle) / 2 - 1;
  const circleSize = { width: scale.circle, height: scale.circle, borderRadius: scale.circle / 2 };
  const skeletonTone = isDark ? '#39464f' : '#c8d2d9';
  // On phones the signed-in pill fits its content, up to the room the wordmark leaves.
  const mobilePillMaxWidth = Math.min(
    300,
    Math.max(190, width - (scale.logoWidth + scale.navPadding * 2 + 10))
  );
  // A short name and score: the skeleton has the size most loaded pills end up with.
  const mobileSkeletonWidth = 190;
  const wordmarkSource = isDark ? AIRS_LOGO_DARK : AIRS_LOGO_LIGHT;
  const ThemeIconComp = isDark ? SunIcon : MoonIcon;
  const themeLabel = isDark ? t('labels.dark') : t('labels.light');

  // ── Palette ────────────────────────────────────────────────────────────────
  const p = isDark
    ? {
        navBg: 'rgba(5,5,22,0.55)',
        navBorder: 'rgba(255,255,255,0.10)',
        pillBg: '#1EE6B5',
        pillBorder: 'transparent',
        pillText: '#064A4B',
        pillSub: 'rgba(232,232,255,0.50)',
        avatarBg: 'rgba(6,74,75,0.20)',
        avatarText: '#064A4B',
        scoreText: 'rgba(6,74,75,0.80)',
        chevron: '#064A4B',
        badgeBg: '#3b5bdb',
        badgeText: '#ffffff',
        accent: '#1EE6B5',
        dropBg: '#0d1020',
        dropBorder: 'rgba(255,255,255,0.10)',
        dropDivider: 'rgba(255,255,255,0.07)',
        dropText: '#e8e8ff',
        dropSub: 'rgba(232,232,255,0.55)',
        navActive: 'rgba(28,203,161,0.14)',
        navActiveBorder: 'rgba(28,203,161,0.32)',
        navActiveText: '#1EE6B5',
        iconIdle: 'rgba(232,232,255,0.55)',
        danger: '#f87171',
        dangerBg: 'rgba(248,113,113,0.09)',
      }
    : {
        navBg: 'rgba(255,255,255,0.55)',
        navBorder: 'rgba(15,23,42,0.12)',
        pillBg: '#064A4B',
        pillBorder: 'transparent',
        pillText: '#ffffff',
        pillSub: '#64748b',
        avatarBg: 'rgba(0,0,0,0.25)',
        avatarText: '#1EE6B5',
        scoreText: '#1EE6B5',
        chevron: 'rgba(255,255,255,0.85)',
        badgeBg: '#3b5bdb',
        badgeText: '#ffffff',
        accent: '#0d9488',
        dropBg: '#ffffff',
        dropBorder: 'rgba(15,23,42,0.14)',
        dropDivider: 'rgba(15,23,42,0.08)',
        dropText: '#0f172a',
        dropSub: '#64748b',
        navActive: 'rgba(13,148,136,0.11)',
        navActiveBorder: 'rgba(13,148,136,0.28)',
        navActiveText: '#0d9488',
        iconIdle: '#64748b',
        danger: '#ef4444',
        dangerBg: 'rgba(239,68,68,0.08)',
      };

  const hasStatus = signedIn && airsScore != null && Number.isFinite(airsScore);
  const tier = hasStatus && airsScore != null ? resolveTier(airsScore) : null;
  // Below Bronze a person is at Green, the base level, and it shows like any other tier.
  const statusSpec = hasStatus ? tierSpecOf(tier) : null;
  const tierColor = statusSpec?.color ?? null;
  const tierTextColor = statusSpec
    ? isDark
      ? statusSpec.color
      : {
          green: '#1d6e4b',
          bronze: '#86501f',
          silver: '#4c6078',
          gold: '#756019',
          platinum: '#505d78',
        }[tier ?? 'green']
    : p.accent;
  const statusLabel = statusSpec
    ? t(`profile.tierLabels.${tier ?? 'none'}`, undefined, statusSpec.label)
    : null;
  if (tierColor) {
    p.pillBg = isDark ? '#111e21' : '#f8faf9';
    p.pillBorder = tierColor;
    p.pillText = isDark ? '#e8f0ee' : '#183331';
    p.scoreText = isDark ? '#b3c5c0' : '#506762';
    p.chevron = p.scoreText;
    p.avatarBg = `${tierColor}18`;
    p.avatarText = isDark ? '#e8f0ee' : '#183331';
  }

  if (signedIn && !tierColor) {
    p.pillBg = isDark ? '#263238' : '#e4e9ec';
    p.pillText = isDark ? '#e4e9ec' : '#263238';
    p.avatarText = p.pillText;
    p.chevron = p.pillText;
  }

  const profileName = userDisplayName?.trim() ?? 'Account';
  const profileFirstName = useMemo(() => getFirstName(profileName), [profileName]);
  const initials = useMemo(() => getInitials(profileName), [profileName]);
  // The chosen avatar or the social photo replaces the initials; without either, initials stay.
  const avatarState = useUserAvatarState();
  const showAvatarArt = Boolean(avatarState.choice.kind ?? avatarState.socialUrl);
  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!menuVisible) setSettingsExpanded(false);
  }, [menuVisible]);

  useEffect(() => {
    Animated.timing(dropdownAnimated, {
      toValue: menuVisible ? 1 : 0,
      duration: 280,
      useNativeDriver: true,
    }).start();
  }, [menuVisible, dropdownAnimated]);

  useEffect(() => {
    Animated.timing(notifAnimated, {
      toValue: notifVisible ? 1 : 0,
      duration: 260,
      useNativeDriver: true,
    }).start();
  }, [notifVisible, notifAnimated]);

  useEffect(() => {
    if (unreadCount > 0) {
      badgePulseAnimated.setValue(0);
      Animated.sequence([
        Animated.timing(badgePulseAnimated, {
          toValue: 1.2,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(badgePulseAnimated, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [unreadCount, badgePulseAnimated]);

  const toggleMenu = (): void => {
    setNotifVisible(false);
    setMenuVisible((v) => !v);
  };
  const toggleNotif = (): void => {
    setMenuVisible(false);
    setNotifVisible((v) => !v);
  };
  const handleBrandPress = (): void => {
    dismissAll();
    onNavigate?.('dashboard');
  };

  const anyOpen = menuVisible || notifVisible;
  const dismissAll = (): void => {
    setMenuVisible(false);
    setNotifVisible(false);
  };

  const handleNavSectionPress = (section: NavSection): void => {
    setMenuVisible(false);
    onNavigate?.(section.key);
  };

  // Shared by the dropdown and the full-screen menu on extra small screens.
  const menuItems = (
    <>
      {signedIn && (
        <View
          style={[
            styles.dropHeader,
            isExtraSmall && styles.dropHeaderExtraSmall,
            { borderBottomColor: p.dropDivider },
          ]}
        >
          <View
            style={[
              styles.dropAvatar,
              { backgroundColor: p.avatarBg },
              tierColor && { borderWidth: 1, borderColor: `${tierColor}80` },
            ]}
          >
            {tierColor && <TierAvatarBorder color={tierColor} motionLevel={motionLevel} />}
            {showAvatarArt ? (
              <UserAvatar size={30} initials={initials} />
            ) : (
              <Text style={[styles.dropAvatarText, { color: p.avatarText }]}>{initials}</Text>
            )}
          </View>
          <View style={styles.dropHeaderInfo}>
            <Text style={[styles.dropHeaderName, { color: p.dropText }]} numberOfLines={1}>
              {profileName}
            </Text>
            {userEmail ? (
              <Text style={[styles.dropHeaderEmail, { color: p.dropSub }]} numberOfLines={1}>
                {userEmail}
              </Text>
            ) : null}
            {airsScore != null && (
              <View
                testID='dropdown-tier-badge'
                style={[
                  styles.dropScorePill,
                  {
                    backgroundColor: tierColor ? `${tierColor}14` : p.navActive,
                    borderWidth: 1,
                    borderColor: tierColor ? `${tierColor}80` : 'transparent',
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  ellipsizeMode='tail'
                  style={[styles.dropScoreText, { color: tierTextColor, flexShrink: 1 }]}
                >
                  {airsScore.toLocaleString()} Airs
                  {statusLabel ? ` · ${statusLabel}` : ''}
                </Text>
              </View>
            )}
          </View>
        </View>
      )}

      {/* Sign in */}
      {!signedIn && (
        <TouchableOpacity
          style={[
            styles.navItem,
            isExtraSmall && styles.navItemExtraSmall,
            { backgroundColor: 'transparent' },
          ]}
          onPress={() => {
            setMenuVisible(false);
            onSignIn();
          }}
          activeOpacity={0.8}
        >
          <LogInIcon size={15} color={p.accent} />
          <Text style={[styles.navItemText, { color: p.dropText }]}>{t('labels.signIn')}</Text>
        </TouchableOpacity>
      )}

      {/* Nav items - only show when signed in */}
      {signedIn && (
        <View style={[styles.navSectionGroup, { borderBottomColor: p.dropDivider }]}>
          {NAV_SECTIONS.map((section) => {
            const isActive = activeSection === section.key;
            const IconComp = section.icon;
            return (
              <TouchableOpacity
                key={section.key}
                style={[
                  styles.navItem,
                  isExtraSmall && styles.navItemExtraSmall,
                  {
                    backgroundColor: isActive ? p.navActive : 'transparent',
                    borderWidth: isActive ? 1 : 0,
                    borderColor: isActive ? p.navActiveBorder : 'transparent',
                  },
                ]}
                onPress={() => handleNavSectionPress(section)}
                activeOpacity={0.8}
              >
                <IconComp size={15} color={isActive ? p.navActiveText : p.iconIdle} />
                <Text
                  style={[
                    styles.navItemText,
                    {
                      color: isActive ? p.navActiveText : p.dropText,
                    },
                    isActive && styles.navItemTextActive,
                  ]}
                >
                  {section.label}
                </Text>
                {isActive ? (
                  <View style={[styles.activeIndicator, { backgroundColor: p.accent }]} />
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Settings expandable - only show when signed in */}
      {signedIn && (
        <TouchableOpacity
          style={[
            styles.navItem,
            isExtraSmall && styles.navItemExtraSmall,
            { backgroundColor: 'transparent' },
          ]}
          onPress={() => setSettingsExpanded((v) => !v)}
          activeOpacity={0.8}
        >
          <SettingsIcon size={15} color={p.iconIdle} />
          <Text style={[styles.navItemText, { color: p.dropText, flex: 1 }]}>
            {t('labels.settings')}
          </Text>
          {settingsExpanded ? (
            <ChevronDownIcon size={13} color={p.chevron} />
          ) : (
            <ChevronRightIcon size={13} color={p.chevron} />
          )}
        </TouchableOpacity>
      )}

      <AnimatedCollapsibleContent expanded={settingsExpanded}>
        <TouchableOpacity
          style={[styles.navSubItem, { backgroundColor: 'transparent' }]}
          onPress={onCycleLanguage}
          activeOpacity={0.8}
        >
          <LanguagesIcon size={14} color={p.iconIdle} />
          <Text style={[styles.navItemText, { color: p.dropText, flex: 1 }]}>
            {t('labels.language')}
          </Text>
          <Text style={[styles.navItemValue, { color: p.accent }]}>
            {getLocaleLabel(language, language)}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navSubItem, { backgroundColor: 'transparent' }]}
          onPress={onToggleTheme}
          activeOpacity={0.8}
        >
          <ThemeIconComp size={14} color={p.iconIdle} />
          <Text style={[styles.navItemText, { color: p.dropText, flex: 1 }]}>
            {t('labels.theme')}
          </Text>
          <Text style={[styles.navItemValue, { color: p.accent }]}>{themeLabel}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navSubItem, { backgroundColor: 'transparent' }]}
          onPress={() => onCycleMotionLevel?.()}
          activeOpacity={0.8}
        >
          <ZapIcon size={14} color={p.iconIdle} />
          <Text style={[styles.navItemText, { color: p.dropText, flex: 1 }]}>Animación</Text>
          <Text style={[styles.navItemValue, { color: p.accent }]}>
            {motionLevel === 'full' ? 'Full' : motionLevel === 'low' ? 'Low' : 'Off'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navSubItem, { backgroundColor: 'transparent' }]}
          onPress={() => {
            setMenuVisible(false);
            onOpenSettings();
          }}
          activeOpacity={0.8}
        >
          <SettingsIcon size={14} color={p.iconIdle} />
          <Text style={[styles.navItemText, { color: p.dropText }]}>
            {t('navigation.moreSettings')}
          </Text>
        </TouchableOpacity>
      </AnimatedCollapsibleContent>

      {/* Sign out */}
      {signedIn && (
        <TouchableOpacity
          style={[
            styles.navItem,
            isExtraSmall && styles.navItemExtraSmall,
            { backgroundColor: p.dangerBg },
          ]}
          onPress={() => {
            setMenuVisible(false);
            onSignOut();
          }}
          activeOpacity={0.8}
        >
          <LogOutIcon size={15} color={p.danger} />
          <Text style={[styles.navItemText, { color: p.danger }]}>Sign Out</Text>
        </TouchableOpacity>
      )}
    </>
  );

  return (
    // Outer wrapper: fills the absolute slot in Dashboard
    <View style={styles.wrapper}>
      {/* ── Full-screen dismiss overlay (closes dropdown on outside tap) ── */}
      {anyOpen && (
        <Pressable style={[styles.dismissOverlay, { width, height }]} onPress={dismissAll} />
      )}

      {/* ── Glass nav bar ────────────────────────────────────────────────── */}
      <View
        style={[
          styles.navBar,
          isMobile && styles.navBarMobile,
          { borderBottomColor: p.navBorder },
          !isMobile && { paddingHorizontal: getContentGutter(width, 24) },
        ]}
      >
        {/* Glass background — clipped separately so dropdown can overflow */}
        <View
          style={[
            styles.navBarGlass,
            isMobile && styles.navBarGlassMobile,
            { borderBottomColor: p.navBorder },
          ]}
        >
          <BlurView
            intensity={isDark ? 52 : 40}
            tint={isDark ? 'dark' : 'light'}
            style={StyleSheet.absoluteFill}
          />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: p.navBg }]} />
        </View>

        {/* Left: Airs wordmark + brand mark + byline */}
        <View style={styles.logoArea}>
          <Pressable
            accessibilityRole='button'
            accessibilityLabel={signedIn ? t('navigation.logoDashboard') : t('navigation.logoHome')}
            onPress={handleBrandPress}
            style={({ pressed }) => [
              styles.logoButton,
              isMobile && styles.logoButtonMobile,
              pressed && styles.logoButtonPressed,
            ]}
          >
            <View style={styles.logoBrand}>
              {/* Wordmark row: "Airs" SVG + mark */}
              <ExpoImage
                source={wordmarkSource}
                style={{ width: scale.logoWidth, height: scale.logoHeight }}
                contentFit='contain'
              />
            </View>
          </Pressable>
        </View>

        {/* Right: profile pill (notification badge inside) or hamburger on extra small */}
        <View style={[styles.rightArea, isMobile && styles.rightAreaMobile]}>
          {badgeLoading && (
            <View
              testID='account-badge-skeleton'
              accessibilityRole='progressbar'
              accessibilityLabel={t('common.loading', undefined, 'Loading account')}
              accessibilityState={{ busy: true }}
              style={[
                styles.profilePill,
                isMobile && styles.profilePillMobile,
                {
                  width: isExtraSmall ? scale.pill : isMobile ? mobileSkeletonWidth : 300,
                  maxWidth: '100%',
                  height: scale.pill,
                  paddingLeft: pillInset,
                  paddingRight: pillInset,
                  backgroundColor: isDark ? '#202a32' : '#e4e9ec',
                  boxShadow: 'none',
                },
              ]}
            >
              {/* Same layout as the loaded pill: avatar, name and score, then the two controls. */}
              <View style={[circleSize, { backgroundColor: skeletonTone }]} />
              {!isExtraSmall && (
                <>
                  <View style={styles.skeletonText}>
                    <View
                      style={[
                        styles.skeletonLine,
                        { width: '72%', height: Math.round(scale.name * 0.75) },
                        { backgroundColor: skeletonTone },
                      ]}
                    />
                    <View
                      style={[
                        styles.skeletonLine,
                        { width: '52%', height: Math.round(scale.score * 0.75) },
                        { backgroundColor: skeletonTone },
                      ]}
                    />
                  </View>
                  <View style={[circleSize, { backgroundColor: skeletonTone }]} />
                  <View style={[circleSize, { backgroundColor: skeletonTone }]} />
                </>
              )}
            </View>
          )}
          {/* ── Hamburger menu button (extra small screens only) ────────── */}
          {!badgeLoading && isExtraSmall && (
            <TouchableOpacity
              style={[
                styles.hamburgerButton,
                { width: scale.pill, height: scale.pill, borderRadius: scale.pill / 2 },
                { backgroundColor: p.pillBg, borderColor: p.pillBorder },
              ]}
              onPress={toggleMenu}
              activeOpacity={0.85}
              testID='nav-hamburger'
              accessibilityRole='button'
              accessibilityLabel={t('common.menu', undefined, 'Menu')}
              accessibilityState={{ expanded: menuVisible }}
            >
              {menuVisible ? (
                <CloseIcon size={20} color={p.pillText} />
              ) : (
                <MenuIcon size={20} color={p.pillText} />
              )}
            </TouchableOpacity>
          )}

          {/* ── Profile trigger pill (normal screens) ────────────────────── */}
          {!badgeLoading && !isExtraSmall && (
            <View style={styles.profileContainer}>
              <TouchableOpacity
                testID='account-badge-pill'
                style={[
                  styles.profilePill,
                  signedIn &&
                    (isMobile
                      ? [styles.signedInPillMobile, { maxWidth: mobilePillMaxWidth }]
                      : { minWidth: 300 }),
                  isMobile && styles.profilePillMobile,
                  { height: scale.pill, paddingLeft: pillInset, paddingRight: pillInset },
                  { backgroundColor: p.pillBg, borderColor: p.pillBorder },
                  tierColor && {
                    borderTopColor: `${tierColor}80`,
                    borderBottomColor: tierColor,
                    boxShadow: `inset 0px 1px 0px ${
                      isDark ? '#ffffff12' : '#ffffff'
                    }, 0px 3px 12px ${tierColor}12`,
                  },
                ]}
                onPress={toggleMenu}
                activeOpacity={0.85}
                accessibilityRole='button'
                accessibilityState={{ expanded: menuVisible }}
              >
                {/* Avatar + name open the profile directly; the chevron opens the menu */}
                <TouchableOpacity
                  testID='account-badge-profile'
                  style={[styles.profileLink, isMobile && styles.profileLinkMobile]}
                  disabled={!signedIn}
                  onPress={(e) => {
                    e.stopPropagation();
                    dismissAll();
                    onOpenProfile();
                  }}
                  activeOpacity={0.7}
                  accessibilityRole='link'
                  accessibilityLabel={t('labels.profile', undefined, 'Profile')}
                >
                  <View style={[styles.avatar, circleSize, { backgroundColor: p.avatarBg }]}>
                    {tierColor && <TierAvatarBorder color={tierColor} motionLevel={motionLevel} />}
                    {signedIn && showAvatarArt ? (
                      <UserAvatar size={scale.circle - 6} initials={initials} />
                    ) : signedIn ? (
                      <Text
                        style={[
                          styles.avatarText,
                          { fontSize: scale.initials, color: p.avatarText },
                        ]}
                      >
                        {initials}
                      </Text>
                    ) : (
                      <AirsBrandMark
                        size={Math.round(scale.circle * 0.45)}
                        fillColor={brandMarkFill}
                        cutoutColor={brandMarkCutout}
                      />
                    )}
                  </View>

                  {/* Name + score (hidden on extra small screens) */}
                  {signedIn && !isExtraSmall && (
                    <View style={[styles.nameBlock, isMobile && styles.nameBlockMobile]}>
                      <Text
                        style={[
                          styles.pillName,
                          { fontSize: scale.name, lineHeight: scale.nameLine, color: p.pillText },
                        ]}
                        numberOfLines={1}
                      >
                        {profileFirstName}
                      </Text>
                      {airsScore != null && (
                        <Text
                          style={[
                            styles.pillScore,
                            {
                              fontSize: scale.score,
                              lineHeight: scale.scoreLine,
                              color: p.scoreText,
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {airsScore.toLocaleString()} Airs
                          {statusLabel ? ` · ${statusLabel}` : ''}
                        </Text>
                      )}
                    </View>
                  )}
                </TouchableOpacity>

                {/* Notification badge */}
                <TouchableOpacity
                  testID='account-badge-bell'
                  style={[
                    styles.notifBadge,
                    circleSize,
                    { backgroundColor: `${p.pillText}1A`, borderColor: `${p.pillText}26` },
                  ]}
                  onPress={(e) => {
                    e.stopPropagation();
                    toggleNotif();
                  }}
                  hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                >
                  <BellIcon size={scale.icon} color={p.pillText} />
                  {unreadCount > 0 && (
                    <Animated.View
                      style={[
                        styles.badgeOverlay,
                        { backgroundColor: p.badgeBg },
                        {
                          transform: [
                            {
                              scale: badgePulseAnimated,
                            },
                          ],
                        },
                      ]}
                    >
                      <Text style={[styles.badgeCount, { color: p.badgeText }]}>
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </Text>
                    </Animated.View>
                  )}
                </TouchableOpacity>

                {/* Dropdown chevron (hidden on extra small screens) */}
                {!isExtraSmall && (
                  <View
                    testID='account-badge-chevron'
                    style={[
                      styles.notifBadge,
                      circleSize,
                      {
                        backgroundColor: `${p.pillText}${menuVisible ? '2E' : '1A'}`,
                        borderColor: `${p.pillText}26`,
                      },
                    ]}
                  >
                    {menuVisible ? (
                      <ChevronUpIcon size={scale.chevron} strokeWidth={2.5} color={p.pillText} />
                    ) : (
                      <ChevronDownIcon size={scale.chevron} strokeWidth={2.5} color={p.pillText} />
                    )}
                  </View>
                )}
              </TouchableOpacity>

              {/* ── Profile + Nav dropdown ─────────────────────────────────── */}
              {menuVisible && (
                <Animated.View
                  style={[
                    styles.dropdown,
                    { top: scale.pill + 8 },
                    { backgroundColor: p.dropBg, borderColor: p.dropBorder },
                    {
                      opacity: dropdownAnimated,
                      transform: [
                        {
                          scale: dropdownAnimated.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.92, 1],
                          }),
                        },
                        {
                          translateY: dropdownAnimated.interpolate({
                            inputRange: [0, 1],
                            outputRange: [-8, 0],
                          }),
                        },
                      ],
                    },
                    { overflow: 'hidden' },
                  ]}
                >
                  <Animated.View
                    style={{
                      position: 'absolute',
                      top: 0,
                      right: 0,
                      bottom: 0,
                      left: 0,
                      borderRadius: 16,
                      opacity: dropdownAnimated.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, 1],
                      }),
                      ...createShadowStyle({
                        color: '#05100d',
                        offsetX: 0,
                        offsetY: 4,
                        opacity: 0,
                        radius: 2,
                      }),
                      shadowOpacity: dropdownAnimated.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, 0.28],
                      }),
                      shadowRadius: dropdownAnimated.interpolate({
                        inputRange: [0, 1],
                        outputRange: [2, 12],
                      }),
                    }}
                    pointerEvents='none'
                  />
                  {menuItems}
                </Animated.View>
              )}

              {/* ── Notification dropdown: same anchor as the menu, under the pill ── */}
              <Animated.View
                testID='notification-dropdown-anchor'
                pointerEvents={notifVisible ? 'auto' : 'none'}
                style={[
                  styles.notifDropdownWrapper,
                  { top: scale.pill + 8, width: Math.min(300, width - scale.navPadding * 2 - 8) },
                  {
                    opacity: notifAnimated,
                    transform: [
                      {
                        scale: notifAnimated.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.94, 1],
                        }),
                      },
                    ],
                  },
                ]}
              >
                {notifVisible && (
                  <NotificationDropdown
                    notifications={notifications}
                    isDark={isDark}
                    onMarkAllRead={() => onMarkAllNotificationsRead?.()}
                    onDismiss={(id) => onDismissNotification?.(id)}
                    onClose={() => setNotifVisible(false)}
                    onNavigateToCenter={() => {
                      setNotifVisible(false);
                      onNavigateToNotifications?.();
                    }}
                  />
                )}
              </Animated.View>
            </View>
          )}
        </View>
      </View>

      {/* ── Full-screen menu (extra small screens, opened by the hamburger) ── */}
      {isExtraSmall && (
        <Modal
          visible={menuVisible}
          animationType='fade'
          transparent
          statusBarTranslucent
          onRequestClose={() => setMenuVisible(false)}
        >
          <SafeAreaView
            testID='fullscreen-menu'
            style={[styles.fullMenu, { backgroundColor: p.dropBg }]}
          >
            <View style={[styles.fullMenuHeader, { borderBottomColor: p.dropDivider }]}>
              <ExpoImage
                source={wordmarkSource}
                style={{ width: NAV_SCALE.mobile.logoWidth, height: NAV_SCALE.mobile.logoHeight }}
                contentFit='contain'
              />
              <TouchableOpacity
                testID='fullscreen-menu-close'
                accessibilityRole='button'
                accessibilityLabel={t('common.close', undefined, 'Close menu')}
                style={[
                  styles.hamburgerButton,
                  {
                    width: NAV_SCALE.mobile.pill,
                    height: NAV_SCALE.mobile.pill,
                    borderRadius: NAV_SCALE.mobile.pill / 2,
                  },
                  { backgroundColor: p.pillBg, borderColor: p.pillBorder },
                ]}
                onPress={() => setMenuVisible(false)}
                activeOpacity={0.85}
              >
                <CloseIcon size={20} color={p.pillText} />
              </TouchableOpacity>
            </View>
            <ScrollView
              contentContainerStyle={styles.fullMenuBody}
              showsVerticalScrollIndicator={false}
            >
              {signedIn && (
                <TouchableOpacity
                  testID='fullscreen-menu-notifications'
                  style={[styles.navItem, styles.navItemExtraSmall]}
                  onPress={() => {
                    setMenuVisible(false);
                    if (onNavigateToNotifications) {
                      onNavigateToNotifications();
                    } else {
                      setNotifVisible(true);
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <BellIcon size={15} color={p.iconIdle} />
                  <Text style={[styles.navItemText, { color: p.dropText, flex: 1 }]}>
                    {t('notifications.ui.title', undefined, 'Notifications')}
                  </Text>
                  {unreadCount > 0 && (
                    <View style={[styles.fullMenuCount, { backgroundColor: p.badgeBg }]}>
                      <Text style={[styles.badgeCount, { color: p.badgeText }]}>
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              )}
              {menuItems}
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    zIndex: 1000,
  },
  dismissOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 990,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 16,
    // NO overflow: 'hidden' here — dropdown must render beyond these bounds
    zIndex: 1100,
    position: 'relative',
  },
  navBarMobile: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  // Separate clipped layer for blur + tint so it doesn't clip the dropdown
  navBarGlass: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  navBarGlassMobile: {
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
  },
  logoArea: {
    flex: 1,
    minWidth: 0,
    maxWidth: '55%',
    justifyContent: 'center',
  },
  logoButton: {
    alignSelf: 'flex-start',
    borderRadius: 16,
    paddingRight: 8,
    paddingVertical: 2,
  },
  logoButtonMobile: {
    paddingRight: 4,
    paddingVertical: 1,
  },
  logoButtonPressed: {
    opacity: 0.78,
  },
  logoBrand: {
    gap: 2,
  },
  logoMarkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  logoMarkRowMobile: {
    gap: 4,
  },
  bylineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 2,
  },
  bylineBy: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  bylineLogo: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  bylineSubtitle: {
    fontFamily: ANEK_EXPANDED_FAMILY,
    fontSize: 10,
    fontWeight: '500',
    letterSpacing: 0.05,
    flexShrink: 1,
  },
  bylineSubtitleMobile: {
    fontFamily: ANEK_EXPANDED_FAMILY,
    fontSize: 9,
    fontWeight: '400',
  },
  rightArea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
    maxWidth: '45%',
  },

  rightAreaMobile: {
    // Reserve room for the logo and keep the pill within the navbar's gutters.
    maxWidth: '75%',
    minWidth: 0,
    flexShrink: 1,
  },

  // ── Profile pill ────────────────────────────────────────────────────────
  profileContainer: {
    position: 'relative',
    minWidth: 0,
    maxWidth: '100%',
    flexShrink: 1,
  },
  profilePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 999,
    boxShadow: '0px 10px 22px rgba(30, 230, 181, 0.18)',
  },
  signedInPillMobile: {
    minWidth: 0,
  },
  profilePillMobile: {
    gap: 6,
  },
  hamburgerButton: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: ANEK_EXPANDED_FAMILY,
    fontWeight: '800',
  },
  profileLink: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  profileLinkMobile: {
    gap: 6,
    flexGrow: 0,
    flexShrink: 1,
    flexBasis: 'auto',
  },
  nameBlock: {
    flex: 1,
    minWidth: 0,
    gap: 1,
    maxWidth: 180,
  },
  nameBlockMobile: {
    maxWidth: undefined,
    flexGrow: 0,
    flexShrink: 1,
    flexBasis: 'auto',
  },
  pillName: {
    fontWeight: '700',
    fontFamily: 'Sculpin-Bold',
  },
  pillScore: {
    fontWeight: '600',
  },
  notifBadge: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
  },
  skeletonText: { flex: 1, minWidth: 0, gap: 6, paddingHorizontal: 2 },
  skeletonLine: { borderRadius: 999 },
  badgeOverlay: {
    position: 'absolute',
    top: -3,
    right: -6,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeCount: {
    fontSize: 8,
    fontWeight: '900',
    lineHeight: 10,
  },

  // ── Dropdown ────────────────────────────────────────────────────────────
  dropdownOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    zIndex: 1900,
  },
  dropdown: {
    position: 'absolute',
    right: 0,
    width: 220,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 6,
    gap: 2,
    boxShadow: '0px 18px 34px rgba(5, 16, 13, 0.28)',
    zIndex: 1200,
  },
  fullMenu: {
    flex: 1,
  },
  fullMenuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  fullMenuBody: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 4,
  },
  fullMenuCount: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    marginBottom: 4,
  },
  dropHeaderExtraSmall: {
    paddingHorizontal: 6,
    paddingTop: 6,
    paddingBottom: 8,
    marginBottom: 2,
  },
  dropAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  dropAvatarText: {
    fontFamily: ANEK_EXPANDED_FAMILY,
    fontSize: 14,
    fontWeight: '800',
  },
  dropHeaderInfo: {
    flex: 1,
    gap: 3,
  },
  dropHeaderName: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Sculpin-Bold',
  },
  dropHeaderEmail: {
    fontSize: 10,
  },
  dropScorePill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 2,
  },
  dropScoreText: {
    fontFamily: ANEK_EXPANDED_FAMILY,
    fontSize: 10,
    fontWeight: '700',
  },
  navSectionGroup: {
    borderBottomWidth: 1,
    paddingBottom: 4,
    marginBottom: 2,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    position: 'relative',
  },
  navItemExtraSmall: {
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 8,
  },
  navItemText: {
    fontSize: 13,
    fontWeight: '500',
    fontFamily: 'Sculpin-Bold',
  },
  navItemTextActive: {
    fontWeight: '700',
    fontFamily: 'Sculpin-Bold',
  },
  activeIndicator: {
    position: 'absolute',
    right: 10,
    width: 5,
    height: 5,
    borderRadius: 999,
  },
  navSubItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    marginLeft: 8,
  },
  navItemValue: {
    fontFamily: ANEK_EXPANDED_FAMILY,
    fontSize: 11,
    fontWeight: '700',
  },

  // ── Notification dropdown wrapper ───────────────────────────────────────
  notifDropdownWrapper: {
    position: 'absolute',
    right: 0,
    zIndex: 1300,
  },
});
