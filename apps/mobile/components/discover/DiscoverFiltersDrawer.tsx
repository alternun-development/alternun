import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SlidersHorizontal, X, type LucideProps } from 'lucide-react-native';
import { useAppTranslation } from '../i18n/useAppTranslation';
import { useFullMotion } from '../common/useFullMotion';
import { SCULPIN_FONT_FAMILY } from '../theme/fonts';
import { activeDiscoverFilterCount, emptyDiscoverFilters } from './discoverCatalog';
import type {
  DiscoverFacetOption,
  DiscoverFilter,
  DiscoverFiltersDrawerProps,
  DiscoverSort,
} from './types';

const SlidersIcon = SlidersHorizontal as React.FC<LucideProps>;
const XIcon = X as React.FC<LucideProps>;

const KINDS: readonly DiscoverFilter[] = ['all', 'project', 'enterprise'];
const SORTS: readonly DiscoverSort[] = ['suggested', 'az', 'za'];
const SIDE_PANEL_MIN_WIDTH = 720;
const SIDE_PANEL_WIDTH = 420;

const toggle = (values: string[], value: string): string[] =>
  values.includes(value) ? values.filter((item) => item !== value) : [...values, value];

/**
 * Every discovery filter in one place: a side drawer on wide screens, a bottom sheet on phones.
 * Changes apply as they are made; the footer button shows how many results are left and closes.
 */
export default function DiscoverFiltersDrawer({
  visible,
  onClose,
  isDark,
  filters,
  onChange,
  facets,
  resultCount,
}: DiscoverFiltersDrawerProps): React.JSX.Element {
  const { t } = useAppTranslation('mobile');
  const { width, height } = useWindowDimensions();
  const fullMotion = useFullMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const [rendered, setRendered] = useState(visible);
  const side = width >= SIDE_PANEL_MIN_WIDTH;
  const panelWidth = Math.min(SIDE_PANEL_WIDTH, width);

  const accent = isDark ? '#1de4b4' : '#0d9488';
  const onAccent = isDark ? '#04241c' : '#ffffff';
  const text = isDark ? '#dce5ff' : '#0f172a';
  const muted = isDark ? 'rgba(220,229,255,0.66)' : '#64748b';
  const surface = isDark ? '#0b121b' : '#ffffff';
  const border = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.12)';

  useEffect(() => {
    if (visible) setRendered(true);
    const done = visible ? undefined : () => setRendered(false);
    if (!fullMotion) {
      progress.setValue(visible ? 1 : 0);
      done?.();
      return;
    }
    Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: visible ? 260 : 200,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => done?.());
  }, [fullMotion, progress, visible]);

  const categoryLabel = (code: string): string => {
    const key = `explorer.categories.${code}`;
    const label = t(key);
    return !label || label === key ? code : label;
  };

  const setKind = (kind: DiscoverFilter): void =>
    onChange({
      ...filters,
      kind,
      // A topic of the other kind would hide everything, so it goes with the switch.
      categories: kind === 'enterprise' ? [] : filters.categories,
      sectors: kind === 'project' ? [] : filters.sectors,
    });

  const chip = (
    key: string,
    label: string,
    selected: boolean,
    onPress: () => void,
    count?: number,
    role: 'radio' | 'checkbox' = 'checkbox'
  ): React.JSX.Element => (
    <Pressable
      key={key}
      testID={`discover-filters-${key}`}
      accessibilityRole={role}
      accessibilityState={{ checked: selected, selected }}
      aria-checked={selected}
      onPress={onPress}
      style={({ hovered }) => [
        styles.chip,
        selected
          ? { backgroundColor: accent, borderColor: accent }
          : { borderColor: hovered ? accent : border },
      ]}
    >
      <Text style={[styles.chipText, { color: selected ? onAccent : text }]}>
        {label}
        {count === undefined ? '' : ` · ${count}`}
      </Text>
    </Pressable>
  );

  const section = (title: string, children: React.ReactNode, testID: string): React.JSX.Element => (
    <View testID={testID} style={styles.section}>
      <Text style={[styles.sectionTitle, { color: muted }]}>{title}</Text>
      <View style={styles.chips}>{children}</View>
    </View>
  );

  const facetChips = (
    prefix: string,
    options: DiscoverFacetOption[],
    selected: string[],
    onToggle: (value: string) => void,
    label: (value: string) => string = (value) => value
  ): React.ReactNode =>
    options.map((option) =>
      chip(
        `${prefix}-${option.value}`,
        label(option.value),
        selected.includes(option.value),
        () => onToggle(option.value),
        option.count
      )
    );

  const hasChanges = activeDiscoverFilterCount(filters) > 0 || filters.sort !== 'suggested';

  return (
    <Modal transparent visible={rendered} animationType='none' onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, { opacity: progress }]}>
        <Pressable
          testID='discover-filters-backdrop'
          accessibilityRole='button'
          accessibilityLabel={t('discover.filters.close')}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <Animated.View
        testID='discover-filters-drawer'
        accessibilityViewIsModal
        style={[
          styles.panel,
          side
            ? [styles.sidePanel, { width: panelWidth }]
            : [styles.sheet, { maxHeight: Math.round(height * 0.88) }],
          {
            backgroundColor: surface,
            borderColor: border,
            transform: side
              ? [
                  {
                    translateX: progress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [panelWidth, 0],
                    }),
                  },
                ]
              : [
                  {
                    translateY: progress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [height, 0],
                    }),
                  },
                ],
          },
        ]}
      >
        <View style={[styles.header, { borderColor: border }]}>
          <SlidersIcon size={20} color={accent} strokeWidth={2.2} />
          <Text accessibilityRole='header' style={[styles.title, { color: text }]}>
            {t('discover.filters.title')}
          </Text>
          <Pressable
            testID='discover-filters-close'
            accessibilityRole='button'
            accessibilityLabel={t('discover.filters.close')}
            onPress={onClose}
            hitSlop={8}
            style={[styles.closeButton, { borderColor: border }]}
          >
            <XIcon size={18} color={text} />
          </Pressable>
        </View>

        <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
          {section(
            t('discover.filters.type'),
            KINDS.map((kind) =>
              chip(
                `kind-${kind}`,
                t(`discover.filter.${kind}`),
                filters.kind === kind,
                () => setKind(kind),
                facets.kinds[kind],
                'radio'
              )
            ),
            'discover-filters-type'
          )}
          {facets.regions.length > 0
            ? section(
                t('discover.filters.region'),
                facetChips('region', facets.regions, filters.regions, (value) =>
                  onChange({ ...filters, regions: toggle(filters.regions, value) })
                ),
                'discover-filters-region'
              )
            : null}
          {filters.kind !== 'enterprise' && facets.categories.length > 0
            ? section(
                t('discover.filters.category'),
                facetChips(
                  'category',
                  facets.categories,
                  filters.categories,
                  (value) =>
                    onChange({ ...filters, categories: toggle(filters.categories, value) }),
                  categoryLabel
                ),
                'discover-filters-category'
              )
            : null}
          {filters.kind !== 'project' && facets.sectors.length > 0
            ? section(
                t('discover.filters.sector'),
                facetChips('sector', facets.sectors, filters.sectors, (value) =>
                  onChange({ ...filters, sectors: toggle(filters.sectors, value) })
                ),
                'discover-filters-sector'
              )
            : null}
          {section(
            t('discover.filters.sort'),
            SORTS.map((sort) =>
              chip(
                `sort-${sort}`,
                t(`discover.filters.sortOptions.${sort}`),
                filters.sort === sort,
                () => onChange({ ...filters, sort }),
                undefined,
                'radio'
              )
            ),
            'discover-filters-sort'
          )}
        </ScrollView>

        <View style={[styles.footer, { borderColor: border }]}>
          <Pressable
            testID='discover-filters-clear'
            accessibilityRole='button'
            accessibilityState={{ disabled: !hasChanges }}
            disabled={!hasChanges}
            onPress={() => onChange(emptyDiscoverFilters())}
            style={[styles.secondary, { borderColor: border, opacity: hasChanges ? 1 : 0.45 }]}
          >
            <Text style={[styles.secondaryText, { color: text }]}>
              {t('discover.filters.clear')}
            </Text>
          </Pressable>
          <Pressable
            testID='discover-filters-apply'
            accessibilityRole='button'
            onPress={onClose}
            style={({ pressed }) => [
              styles.primary,
              { backgroundColor: accent, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={[styles.primaryText, { color: onAccent }]}>
              {t('discover.filters.apply', { count: resultCount })}
            </Text>
          </Pressable>
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2,6,12,0.62)',
  },
  panel: {
    position: 'absolute',
    borderWidth: 1,
    overflow: 'hidden',
  },
  sidePanel: {
    top: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 24,
    borderBottomLeftRadius: 24,
  },
  sheet: {
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 22,
    paddingVertical: 18,
    borderBottomWidth: 1,
  },
  title: {
    flex: 1,
    fontFamily: `${SCULPIN_FONT_FAMILY}-Bold`,
    fontSize: 20,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flexGrow: 0,
    flexShrink: 1,
  },
  bodyContent: {
    padding: 22,
    gap: 22,
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    // Long sector names wrap inside the chip instead of running off a phone screen.
    maxWidth: '100%',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 18,
    borderTopWidth: 1,
    marginTop: 'auto',
  },
  secondary: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  secondaryText: {
    fontSize: 15,
    fontWeight: '700',
  },
  primary: {
    flex: 1.4,
    minHeight: 48,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  primaryText: {
    fontSize: 15,
    fontWeight: '800',
  },
});
