import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ArrowRight,
  Compass,
  LayoutGrid,
  List,
  Rows3,
  Search,
  SlidersHorizontal,
  X,
  type LucideProps,
} from 'lucide-react-native';
import { useAppTranslation } from '../i18n/useAppTranslation';
import { useAppPreferences } from '../settings/AppPreferencesProvider';
import { ViewModeTray } from '../common/ViewModeTray';
import { useFullMotion } from '../common/useFullMotion';
import { ANEK_EXPANDED_FAMILY } from '../theme/fonts';
import { DirectoryPagination } from '../marketplace/DirectoryControls';
import { DIRECTORY_PAGE_SIZE } from '../marketplace/directoryPaging';
import DiscoverFiltersDrawer from './DiscoverFiltersDrawer';
import DiscoverResultCard from './DiscoverResultCard';
import {
  activeDiscoverFilterCount,
  applyDiscoverFilters,
  discoverFacets,
  discoverItemRoute,
  emptyDiscoverFilters,
  filterDiscoverItems,
} from './discoverCatalog';
import { useDiscoverCatalog } from './useDiscoverCatalog';
import type { DiscoverBrowserProps, DiscoverFilters, DiscoverView } from './types';

const ArrowRightIcon = ArrowRight as React.FC<LucideProps>;
const CompassIcon = Compass as React.FC<LucideProps>;
const SearchIcon = Search as React.FC<LucideProps>;
const SlidersIcon = SlidersHorizontal as React.FC<LucideProps>;
const XIcon = X as React.FC<LucideProps>;

const VIEWS: readonly DiscoverView[] = ['grid', 'list', 'compact'];
const VIEW_ICONS = { grid: LayoutGrid, list: List, compact: Rows3 } as const;
const SKELETON_HEIGHT: Readonly<Record<DiscoverView, number>> = {
  grid: 260,
  list: 124,
  compact: 70,
};
const GAP = 16;
// The search field and the view tray share this height.
const FIELD_HEIGHT = 58;
// Below this width the summary cards stack.
const SUMMARY_ROW_MIN_WIDTH = 620;

/** Search and browse the public projects and enterprises; used on the landing and /discover. */
export default function DiscoverBrowser({
  isDark,
  initialQuery = '',
  initialFilter = 'all',
  pageSize,
  onSeeAll,
  focusRequest,
  aside,
}: DiscoverBrowserProps): React.JSX.Element {
  const { t } = useAppTranslation('mobile');
  const { language } = useAppPreferences();
  const router = useRouter();
  const fullMotion = useFullMotion();
  const { items, status, retry } = useDiscoverCatalog(language);
  const [query, setQuery] = useState(initialQuery);
  const [filters, setFilters] = useState<DiscoverFilters>(() =>
    emptyDiscoverFilters(initialFilter)
  );
  const [view, setView] = useState<DiscoverView>('grid');
  const [page, setPage] = useState(1);
  const [width, setWidth] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<TextInput>(null);
  const glow = useRef(new Animated.Value(0)).current;
  const handledFocusRequest = useRef(focusRequest);

  const accent = isDark ? '#1de4b4' : '#0d9488';
  const onAccent = isDark ? '#04241c' : '#ffffff';
  const text = isDark ? '#dce5ff' : '#0f172a';
  const muted = isDark ? 'rgba(220,229,255,0.66)' : '#64748b';
  const surface = isDark ? 'rgba(11,18,27,0.94)' : '#ffffff';
  const border = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.12)';

  const matching = useMemo(() => filterDiscoverItems(items, query, 'all'), [items, query]);
  const facets = useMemo(() => discoverFacets(matching), [matching]);
  const results = useMemo(() => applyDiscoverFilters(matching, filters), [filters, matching]);
  const activeCount = activeDiscoverFilterCount(filters);
  // Same page sizes as the explorer's directories: the grid shows 2 × 2.
  const perPage = pageSize ?? DIRECTORY_PAGE_SIZE[view];
  const pageCount = Math.max(1, Math.ceil(results.length / perPage));
  const currentPage = Math.min(page, pageCount);
  const shown = results.slice((currentPage - 1) * perPage, currentPage * perPage);
  const columns =
    view === 'list'
      ? 1
      : view === 'grid'
      ? width >= 560
        ? 2
        : 1
      : width >= 900
      ? 3
      : width >= 560
      ? 2
      : 1;
  const cardWidth = width > 0 ? Math.floor((width - GAP * (columns - 1)) / columns) : 0;
  const kindLabel = (kind: 'project' | 'enterprise'): string => t(`discover.kind.${kind}`);

  // Someone pressed "Discover" in the hero and the page has scrolled here: focus the search and
  // draw a ring that closes onto the field, so the eye lands on it.
  useEffect(() => {
    if (!focusRequest || focusRequest === handledFocusRequest.current) return;
    handledFocusRequest.current = focusRequest;
    inputRef.current?.focus();
    if (!fullMotion) return;
    glow.setValue(0);
    Animated.sequence([
      Animated.timing(glow, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(glow, { toValue: 0.35, duration: 420, useNativeDriver: true }),
      Animated.timing(glow, { toValue: 1, duration: 420, useNativeDriver: true }),
      Animated.delay(500),
      Animated.timing(glow, {
        toValue: 0,
        duration: 600,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [focusRequest, fullMotion, glow]);

  const changeQuery = (next: string): void => {
    setQuery(next);
    setPage(1);
  };
  const changeFilters = (next: DiscoverFilters): void => {
    setFilters(next);
    setPage(1);
  };

  return (
    <View testID='discover-browser' style={styles.root}>
      <View style={styles.searchRow}>
        <View
          style={[
            styles.search,
            { backgroundColor: surface, borderColor: focused ? accent : border },
          ]}
        >
          <Animated.View
            pointerEvents='none'
            testID='discover-search-glow'
            style={[
              styles.glow,
              {
                borderColor: accent,
                opacity: glow,
                transform: [
                  { scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1] }) },
                ],
              },
            ]}
          />
          <SearchIcon size={20} color={accent} strokeWidth={2.2} />
          <TextInput
            ref={inputRef}
            testID='discover-search'
            accessibilityLabel={t('discover.searchLabel')}
            value={query}
            onChangeText={changeQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={t('discover.searchPlaceholder')}
            placeholderTextColor={muted}
            returnKeyType='search'
            onSubmitEditing={() => onSeeAll?.(query.trim())}
            style={[styles.searchInput, { color: text }]}
          />
          {query ? (
            <Pressable
              testID='discover-search-clear'
              accessibilityRole='button'
              accessibilityLabel={t('discover.clear')}
              onPress={() => changeQuery('')}
              hitSlop={8}
            >
              <XIcon size={18} color={muted} />
            </Pressable>
          ) : null}
          <View style={[styles.divider, { backgroundColor: border }]} />
          <Pressable
            testID='discover-filters-open'
            accessibilityRole='button'
            accessibilityLabel={
              activeCount > 0
                ? t('discover.filters.openActive', { count: activeCount })
                : t('discover.filters.open')
            }
            onPress={() => setDrawerOpen(true)}
            style={({ hovered }) => [
              styles.filtersButton,
              {
                backgroundColor:
                  activeCount > 0 || hovered
                    ? isDark
                      ? 'rgba(30,228,180,0.14)'
                      : 'rgba(13,148,136,0.1)'
                    : 'transparent',
              },
            ]}
          >
            <SlidersIcon size={19} color={activeCount > 0 ? accent : text} strokeWidth={2.2} />
            {activeCount > 0 ? (
              <View style={[styles.badge, { backgroundColor: accent, borderColor: surface }]}>
                <Text style={[styles.badgeText, { color: onAccent }]}>{activeCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>
        <ViewModeTray
          idPrefix='discover'
          label={t('explorer.controls.view.label')}
          value={view}
          onChange={(next) => {
            setView(next);
            setPage(1);
          }}
          options={VIEWS.map((key) => ({
            key,
            label: t(`explorer.controls.view.${key}`),
            icon: VIEW_ICONS[key],
          }))}
          activeColor={accent}
          activeIconColor={onAccent}
          inactiveIconColor={muted}
          borderColor={border}
          backgroundColor={surface}
          height={FIELD_HEIGHT}
        />
      </View>

      <View
        style={styles.grid}
        onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width))}
      >
        {status === 'loading'
          ? [0, 1, 2].slice(0, columns).map((index) => (
              <View
                key={`skeleton-${index}`}
                testID='discover-loading'
                style={[
                  styles.skeleton,
                  {
                    width: cardWidth || '100%',
                    height: SKELETON_HEIGHT[view],
                    backgroundColor: surface,
                    borderColor: border,
                  },
                ]}
              />
            ))
          : null}
        {status === 'error' ? (
          <View style={styles.message}>
            <Text style={[styles.messageText, { color: muted }]}>{t('discover.error')}</Text>
            <Pressable
              testID='discover-retry'
              accessibilityRole='button'
              onPress={retry}
              style={[styles.secondaryButton, { borderColor: accent }]}
            >
              <Text style={[styles.secondaryButtonText, { color: accent }]}>
                {t('discover.retry')}
              </Text>
            </Pressable>
          </View>
        ) : null}
        {status === 'ready' && results.length === 0 ? (
          <Text testID='discover-empty' style={[styles.messageText, { color: muted }]}>
            {query.trim()
              ? t('discover.empty', { query: query.trim() })
              : activeCount > 0
              ? t('discover.emptyFilters')
              : t('discover.none')}
          </Text>
        ) : null}
        {status === 'ready' && cardWidth > 0
          ? shown.map((item) => (
              <DiscoverResultCard
                key={`${item.kind}-${item.slug}`}
                item={item}
                isDark={isDark}
                width={cardWidth}
                view={view}
                kindLabel={kindLabel(item.kind)}
                onPress={() => router.push(discoverItemRoute(item))}
              />
            ))
          : null}
      </View>

      {status === 'ready' ? (
        <DirectoryPagination
          idPrefix='discover'
          label={t('discover.pagination')}
          page={currentPage}
          pageCount={pageCount}
          palette={{ surface, border, text, muted, primaryDeep: accent, fill: accent }}
          t={t}
          onChange={setPage}
        />
      ) : null}
      {Boolean(onSeeAll) || Boolean(aside) ? (
        <View
          testID='discover-summary'
          style={[
            styles.summary,
            width > 0 && width < SUMMARY_ROW_MIN_WIDTH ? styles.summaryStacked : null,
          ]}
        >
          {onSeeAll ? (
            <Pressable
              testID='discover-see-all'
              accessibilityRole='link'
              accessibilityLabel={`${t('discover.seeAll')}: ${t('discover.exploreCard.value', {
                count: items.length,
              })}`}
              onPress={() => onSeeAll(query.trim())}
              style={({ hovered, pressed }) => [
                styles.exploreCard,
                {
                  backgroundColor: isDark ? 'rgba(8,61,57,0.72)' : '#f3fbf9',
                  borderColor: hovered
                    ? accent
                    : isDark
                    ? 'rgba(30,230,181,0.28)'
                    : 'rgba(8,61,57,0.12)',
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}
            >
              <View
                style={[styles.exploreIcon, { backgroundColor: isDark ? '#0b4d47' : '#dff7f0' }]}
              >
                <CompassIcon size={26} color={accent} strokeWidth={2} />
              </View>
              <View style={styles.exploreCopy}>
                <Text
                  style={[
                    styles.exploreLabel,
                    { color: isDark ? 'rgba(232,255,246,0.72)' : '#50716e' },
                  ]}
                >
                  {t('discover.exploreCard.label')}
                </Text>
                <Text style={[styles.exploreValue, { color: isDark ? '#e8fff6' : '#083d39' }]}>
                  {status === 'ready'
                    ? t('discover.exploreCard.value', { count: items.length })
                    : '…'}
                </Text>
                <Text style={[styles.exploreLink, { color: accent }]}>{t('discover.seeAll')}</Text>
              </View>
              <ArrowRightIcon size={20} color={accent} strokeWidth={2.4} />
            </Pressable>
          ) : null}
          {aside ? <View style={styles.summaryAside}>{aside}</View> : null}
        </View>
      ) : null}

      <DiscoverFiltersDrawer
        visible={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        isDark={isDark}
        filters={filters}
        onChange={changeFilters}
        facets={facets}
        resultCount={results.length}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    gap: 18,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  search: {
    flex: 1,
    // Lets the field shrink beside the view tray on phones (web inputs keep a min width).
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: FIELD_HEIGHT,
    borderWidth: 1,
    borderRadius: 999,
    paddingLeft: 20,
    paddingRight: 8,
  },
  glow: {
    position: 'absolute',
    top: -6,
    left: -6,
    right: -6,
    bottom: -6,
    borderWidth: 2,
    borderRadius: 999,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    // The field draws its own focus (mint border and ring); no browser outline on top.
    outlineWidth: 0,
    height: FIELD_HEIGHT - 2,
    fontSize: 16,
  },
  divider: {
    width: 1,
    height: 24,
  },
  filtersButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '900',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
  },
  skeleton: {
    borderWidth: 1,
    borderRadius: 20,
    opacity: 0.7,
  },
  message: {
    width: '100%',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 24,
  },
  messageText: {
    width: '100%',
    textAlign: 'center',
    fontSize: 15,
    paddingVertical: 12,
  },
  summary: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
  },
  summaryStacked: {
    flexDirection: 'column',
  },
  summaryAside: {
    flex: 1,
  },
  exploreCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  exploreIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exploreCopy: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 1,
  },
  exploreLabel: {
    fontFamily: ANEK_EXPANDED_FAMILY,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.35,
    textTransform: 'uppercase',
  },
  exploreValue: {
    fontFamily: ANEK_EXPANDED_FAMILY,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 0.15,
  },
  exploreLink: {
    fontFamily: ANEK_EXPANDED_FAMILY,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  secondaryButton: {
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
