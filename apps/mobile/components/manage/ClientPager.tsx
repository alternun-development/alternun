import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ClientPageSummaryProps } from './types';
import { pluralKey } from '../marketplace/publicDisplay';

/** Page sizes the client lists offer. */
export const CLIENT_PAGE_SIZES = [10, 25, 50] as const;

/** The items of one page, with the page clamped to the pages there are. */
export function pageOf<Item>(
  items: readonly Item[],
  page: number,
  pageSize: number
): { pageItems: Item[]; pageCount: number; currentPage: number } {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const currentPage = Math.min(Math.max(1, page), pageCount);
  return {
    pageItems: items.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    pageCount,
    currentPage,
  };
}

/** "Showing 11–20 of 37 clients" and how many to show per page. Nothing for an empty list. */
export function ClientPageSummary({
  idPrefix,
  total,
  page,
  pageSize,
  onPageSize,
  rangeKey = 'manage.clients.pager.range',
  palette,
  t,
}: ClientPageSummaryProps): React.JSX.Element | null {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <View testID={`${idPrefix}-page-summary`} style={styles.row}>
      <Text
        testID={`${idPrefix}-page-range`}
        accessibilityLiveRegion='polite'
        style={[styles.range, { color: palette.text }]}
      >
        {t(pluralKey(rangeKey, total), { count: total, from, to })}
      </Text>
      <View accessibilityRole='radiogroup' style={styles.sizes}>
        <Text style={[styles.label, { color: palette.muted }]}>
          {t('manage.clients.pager.perPage')}
        </Text>
        {CLIENT_PAGE_SIZES.map((size) => {
          const selected = size === pageSize;
          return (
            <Pressable
              key={size}
              testID={`${idPrefix}-page-size-${size}`}
              accessibilityRole='radio'
              accessibilityState={{ selected }}
              accessibilityLabel={t('manage.clients.pager.perPageOption', { size })}
              onPress={() => onPageSize(size)}
              style={[
                styles.size,
                { borderColor: selected ? palette.primary : palette.border },
                selected && { backgroundColor: palette.mist },
              ]}
            >
              <Text
                style={[styles.sizeText, { color: selected ? palette.primaryDeep : palette.muted }]}
              >
                {size}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  range: { fontWeight: '700', fontSize: 14 },
  sizes: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontSize: 13, marginRight: 2 },
  size: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 4 },
  sizeText: { fontSize: 13, fontWeight: '700' },
});
