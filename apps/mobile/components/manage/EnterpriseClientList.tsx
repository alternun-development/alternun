import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { RotateCcw } from 'lucide-react-native';
import SearchFilterBar, { type SearchFilterOption } from '../common/SearchFilterBar';
import { DirectoryPagination } from '../marketplace/DirectoryControls';
import { CLIENT_PAGE_SIZES, ClientPageSummary, pageOf } from './ClientPager';
import { manageStyles } from './styles';
import { pluralKey } from '../marketplace/publicDisplay';
import type { EnterpriseClientListProps } from './types';
import { formatClientDate } from '../../utils/projectClients';
import type { EnterpriseClient } from '../../utils/enterpriseManage';

const ALL = 'all';

function matches(client: EnterpriseClient, query: string): boolean {
  if (!query) return true;
  return [client.name ?? '', client.email, ...client.venues.map((venue) => venue.name)].some(
    (value) => value.toLowerCase().includes(query)
  );
}

/**
 * The people the enterprise served: medals from its desk, its claim codes and clients its team
 * added. A group also sees its sub-brands' clients, with where each one was served.
 */
export function EnterpriseClientList({
  load,
  enterpriseName,
  palette,
  t,
}: EnterpriseClientListProps): React.JSX.Element {
  const [clients, setClients] = useState<EnterpriseClient[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [venue, setVenue] = useState(ALL);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(CLIENT_PAGE_SIZES[0]);

  const refresh = useCallback(() => {
    setFailed(false);
    setClients(null);
    load()
      .then(setClients)
      .catch(() => setFailed(true));
  }, [load]);

  useEffect(refresh, [refresh]);

  const venues = useMemo(() => {
    const byId = new Map<string, string>();
    for (const client of clients ?? [])
      for (const item of client.venues) byId.set(item.enterpriseId, item.name);
    return Array.from(byId, ([key, label]) => ({ key, label })).sort((a, b) =>
      a.label.localeCompare(b.label)
    );
  }, [clients]);

  const filters: SearchFilterOption[] = useMemo(
    () => [{ key: ALL, label: t('manage.enterprise.clients.allVenues') }, ...venues],
    [venues, t]
  );

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (clients ?? []).filter(
      (client) =>
        matches(client, needle) &&
        (venue === ALL || client.venues.some((item) => item.enterpriseId === venue))
    );
  }, [clients, query, venue]);

  const { pageItems, pageCount, currentPage } = pageOf(visible, page, pageSize);

  if (failed) {
    return (
      <View
        style={[
          manageStyles.card,
          { borderColor: palette.border, backgroundColor: palette.surface },
        ]}
      >
        <Text style={{ color: palette.muted }}>{t('manage.enterprise.clients.error')}</Text>
        <Pressable
          testID='enterprise-client-list-retry'
          accessibilityRole='button'
          onPress={refresh}
          style={[manageStyles.primaryButton, { backgroundColor: palette.fill }]}
        >
          <RotateCcw size={16} color='#effff7' />
          <Text style={manageStyles.primaryButtonText}>{t('manage.retry')}</Text>
        </Pressable>
      </View>
    );
  }

  if (!clients) {
    return <ActivityIndicator testID='enterprise-client-list-loading' color={palette.primary} />;
  }

  return (
    <View testID='enterprise-client-list' style={styles.root}>
      <Text style={[manageStyles.muted, { color: palette.muted }]}>
        {t('manage.enterprise.clients.intro', { name: enterpriseName })}
      </Text>
      <View
        style={[
          manageStyles.card,
          { borderColor: palette.border, backgroundColor: palette.surface },
        ]}
      >
        <SearchFilterBar
          testID='enterprise-client-list-search'
          value={query}
          onChangeText={(value) => {
            setQuery(value);
            setPage(1);
          }}
          placeholder={t('manage.enterprise.clients.search')}
          clearLabel={t('manage.clients.clear')}
          filterLabel={t('manage.enterprise.clients.venueLabel')}
          filters={filters}
          activeFilter={venue}
          onChangeFilter={(key) => {
            setVenue(key);
            setPage(1);
          }}
        />
        <ClientPageSummary
          idPrefix='enterprise-client-list'
          total={visible.length}
          page={currentPage}
          pageSize={pageSize}
          onPageSize={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          palette={palette}
          t={t}
        />
        {visible.length === 0 ? (
          <Text style={{ color: palette.muted }}>
            {t(
              clients.length === 0
                ? 'manage.enterprise.clients.empty'
                : 'manage.enterprise.clients.noMatch'
            )}
          </Text>
        ) : null}
        {pageItems.map((client) => (
          <View
            key={client.email}
            testID={`enterprise-client-${client.email}`}
            style={[styles.row, { borderColor: palette.border }]}
          >
            <View style={styles.rowHead}>
              <View style={styles.who}>
                <Text numberOfLines={1} style={[styles.name, { color: palette.text }]}>
                  {client.name ?? client.email}
                </Text>
                {client.name ? (
                  <Text numberOfLines={1} style={{ color: palette.muted }}>
                    {client.email}
                  </Text>
                ) : null}
              </View>
              <Text
                style={[
                  styles.badge,
                  {
                    color: client.hasAccount ? palette.primaryDeep : palette.muted,
                    borderColor: palette.border,
                  },
                ]}
              >
                {t(
                  client.hasAccount
                    ? 'manage.enterprise.clients.hasAccount'
                    : 'manage.enterprise.clients.noAccount'
                )}
              </Text>
            </View>
            <View style={styles.chips}>
              {client.venues.map((item) => (
                <Text
                  key={item.enterpriseId}
                  style={[styles.chip, { color: palette.text, backgroundColor: palette.mist }]}
                >
                  {item.name}
                </Text>
              ))}
              {client.sources.map((source) => (
                <Text
                  key={source}
                  style={[styles.chip, { color: palette.muted, borderColor: palette.border }]}
                >
                  {t(`manage.enterprise.clients.sources.${source}`)}
                </Text>
              ))}
            </View>
            <Text style={[styles.meta, { color: palette.muted }]}>
              {t(pluralKey('manage.enterprise.clients.seen', client.interactions), {
                count: client.interactions,
                first: formatClientDate(client.firstSeenAt),
                last: formatClientDate(client.lastSeenAt),
              })}
            </Text>
          </View>
        ))}
        <DirectoryPagination
          idPrefix='enterprise-client-list'
          label={t('manage.clients.pagination')}
          page={currentPage}
          pageCount={pageCount}
          palette={palette}
          t={t}
          onChange={setPage}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  row: { borderTopWidth: 1, paddingTop: 12, gap: 8 },
  rowHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  who: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontWeight: '700', fontSize: 15 },
  badge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    fontSize: 12,
    fontWeight: '700',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    fontSize: 12,
    overflow: 'hidden',
  },
  meta: { fontSize: 13 },
});
