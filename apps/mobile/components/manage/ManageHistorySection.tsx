import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ManageHistoryDetail } from './ManageHistoryDetail';
import { personLine, rolesLabel, statusLabel } from './historyLabels';
import { manageStyles } from './styles';
import type { ManageHistorySectionProps } from './types';
import type { ActivityHistoryItem } from '../../utils/activityHistory.types';
import { formatClientDate } from '../../utils/projectClients';

/**
 * "History" sub-tab of the Report tab: every action recorded for an enterprise (with its
 * sub-brands and the projects it owns) or a project, newest first: Airs and awards sent, decisions
 * on them, awards granted or revoked, claim codes. Opening one shows who did it and who got it.
 */
export function ManageHistorySection({
  kind,
  client,
  palette,
  t,
}: ManageHistorySectionProps): React.JSX.Element {
  const [items, setItems] = useState<ActivityHistoryItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const loadFirst = useCallback(() => {
    // A slower answer from an earlier load must not replace a newer one.
    let current = true;
    setLoading(true);
    setError(false);
    client
      .listHistory(0)
      .then((page) => {
        if (!current) return;
        setItems(page.items);
        setHasMore(page.hasMore);
        setNextOffset(page.nextOffset);
      })
      .catch(() => {
        if (current) setError(true);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [client]);

  useEffect(() => loadFirst(), [loadFirst]);

  async function loadMore(): Promise<void> {
    setLoadingMore(true);
    setError(false);
    try {
      const page = await client.listHistory(nextOffset);
      setItems((current) => [...current, ...page.items]);
      setHasMore(page.hasMore);
      setNextOffset(page.nextOffset);
    } catch {
      setError(true);
    } finally {
      setLoadingMore(false);
    }
  }

  if (openId) {
    return (
      <ManageHistoryDetail
        entryId={openId}
        client={client}
        onBack={() => setOpenId(null)}
        palette={palette}
        t={t}
      />
    );
  }

  return (
    <View style={styles.root} testID='manage-history'>
      <Text style={[manageStyles.muted, { color: palette.muted }]}>
        {t(`manage.report.history.intro.${kind}`)}
      </Text>
      <View style={[manageStyles.card, { borderColor: palette.border }]}>
        {loading ? (
          <Text style={[manageStyles.muted, { color: palette.muted }]}>
            {t('manage.report.history.loading')}
          </Text>
        ) : null}
        {!loading && items.length === 0 && !error ? (
          <Text
            testID='manage-history-empty'
            style={[manageStyles.muted, { color: palette.muted }]}
          >
            {t('manage.report.history.empty')}
          </Text>
        ) : null}
        {items.map((item) => (
          <HistoryRow key={item.id} item={item} palette={palette} t={t} onOpen={setOpenId} />
        ))}
        {error ? (
          <View style={styles.errorBox}>
            <Text testID='manage-history-error' style={manageStyles.error}>
              {t('manage.report.history.errors.load')}
            </Text>
            <Pressable
              testID='manage-history-retry'
              accessibilityRole='button'
              onPress={() => (items.length === 0 ? loadFirst() : void loadMore())}
              style={[manageStyles.secondaryButton, { borderColor: palette.border }]}
            >
              <Text style={[manageStyles.secondaryButtonText, { color: palette.text }]}>
                {t('manage.report.history.retry')}
              </Text>
            </Pressable>
          </View>
        ) : null}
        {hasMore && !error ? (
          <Pressable
            testID='manage-history-more'
            accessibilityRole='button'
            accessibilityState={{ disabled: loadingMore }}
            disabled={loadingMore}
            onPress={() => void loadMore()}
            style={[manageStyles.secondaryButton, { borderColor: palette.border }]}
          >
            <Text style={[manageStyles.secondaryButtonText, { color: palette.text }]}>
              {loadingMore ? t('manage.report.history.loading') : t('manage.report.history.more')}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function HistoryRow({
  item,
  palette,
  t,
  onOpen,
}: {
  item: ActivityHistoryItem;
  palette: ManageHistorySectionProps['palette'];
  t: ManageHistorySectionProps['t'];
  onOpen: (id: string) => void;
}): React.JSX.Element {
  const actor = item.actor.system
    ? t('manage.report.history.system')
    : personLine(item.actor) || t('manage.report.history.unknownActor');
  const roles = item.actor.system ? '' : rolesLabel(t, item.actor.roles);
  const recipient = personLine(item.recipient);
  const place = [item.projectName, item.enterpriseName].filter(Boolean).join(' · ');
  return (
    <Pressable
      testID={`manage-history-item-${item.id}`}
      accessibilityRole='button'
      onPress={() => onOpen(item.id)}
      style={[styles.row, { borderColor: palette.border }]}
    >
      <View style={styles.rowHead}>
        <Text style={[styles.kind, { color: palette.text }]}>
          {t(`manage.report.history.kinds.${item.kind}`)}
        </Text>
        <Text style={[styles.date, { color: palette.muted }]}>
          {formatClientDate(item.occurredAt)}
        </Text>
      </View>
      {item.amount !== null ? (
        <Text style={{ color: palette.primaryDeep }}>
          {t('manage.report.history.amount', { amount: item.amount.toLocaleString() })}
          {item.status ? ` · ${statusLabel(t, item.status)}` : ''}
        </Text>
      ) : item.status ? (
        <Text style={{ color: palette.primaryDeep }}>{statusLabel(t, item.status)}</Text>
      ) : null}
      {item.title ? <Text style={{ color: palette.text }}>{item.title}</Text> : null}
      <Text style={[styles.line, { color: palette.muted }]}>
        {t('manage.report.history.by', { actor })}
        {roles ? ` (${roles})` : ''}
      </Text>
      {recipient ? (
        <Text style={[styles.line, { color: palette.muted }]}>
          {t('manage.report.history.to', { recipient })}
        </Text>
      ) : null}
      {place ? <Text style={[styles.line, { color: palette.muted }]}>{place}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  row: { borderBottomWidth: 1, paddingVertical: 10, gap: 2 },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  kind: { fontSize: 15, fontWeight: '800', flexShrink: 1 },
  date: { fontSize: 12 },
  line: { fontSize: 13 },
  errorBox: { gap: 8 },
});
