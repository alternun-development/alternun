import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { personLines, rolesLabel, statusLabel, stepKey } from './historyLabels';
import { manageStyles } from './styles';
import type { ManageHistoryDetailProps } from './types';
import type {
  ActivityHistoryActor,
  ActivityHistoryDetail,
  ActivityHistoryPerson,
} from '../../utils/activityHistory.types';
import { formatClientDate } from '../../utils/projectClients';

/** Full detail of one entry of the history: who did it, who got it, and every step of it. */
export function ManageHistoryDetail({
  entryId,
  client,
  onBack,
  palette,
  t,
}: ManageHistoryDetailProps): React.JSX.Element {
  const [detail, setDetail] = useState<ActivityHistoryDetail | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let current = true;
    setDetail(null);
    setError(false);
    client
      .getHistoryItem(entryId)
      .then((next) => {
        if (current) setDetail(next);
      })
      .catch(() => {
        if (current) setError(true);
      });
    return () => {
      current = false;
    };
  }, [client, entryId]);

  const h = (key: string, params?: Record<string, string | number>): string =>
    t(`manage.report.history.${key}`, params);

  function people(
    title: string,
    person: ActivityHistoryPerson | null,
    extra?: string[]
  ): React.JSX.Element | null {
    const lines = [...(extra ?? []), ...(person ? personLines(person) : [])];
    if (lines.length === 0) return null;
    return (
      <Field title={title} palette={palette}>
        {lines.map((line) => (
          <Text key={line} style={{ color: palette.text }}>
            {line}
          </Text>
        ))}
      </Field>
    );
  }

  function actorLines(actor: ActivityHistoryActor): string[] {
    return actor.system ? [h('system')] : personLines(actor);
  }

  return (
    <View style={styles.root} testID='manage-history-detail'>
      <Pressable
        testID='manage-history-back'
        accessibilityRole='button'
        onPress={onBack}
        style={[manageStyles.secondaryButton, { borderColor: palette.border }]}
      >
        <Text style={[manageStyles.secondaryButtonText, { color: palette.text }]}>{h('back')}</Text>
      </Pressable>
      {error ? (
        <Text testID='manage-history-detail-error' style={manageStyles.error}>
          {h('errors.detail')}
        </Text>
      ) : !detail ? (
        <Text style={[manageStyles.muted, { color: palette.muted }]}>{h('loading')}</Text>
      ) : (
        <View style={[manageStyles.card, { borderColor: palette.border }]}>
          <Text style={[manageStyles.sectionTitle, { color: palette.text }]}>
            {t(`manage.report.history.kinds.${detail.item.kind}`)}
          </Text>
          <Text style={{ color: palette.muted }}>{formatClientDate(detail.item.occurredAt)}</Text>
          {detail.item.title ? (
            <Text style={{ color: palette.text }}>{detail.item.title}</Text>
          ) : null}
          {[detail.item.projectName, detail.item.enterpriseName].filter(Boolean).length > 0 ? (
            <Text style={{ color: palette.muted }}>
              {[detail.item.projectName, detail.item.enterpriseName].filter(Boolean).join(' · ')}
            </Text>
          ) : null}

          <Field title={h('sentBy')} palette={palette}>
            {actorLines(detail.item.actor).map((line) => (
              <Text key={line} style={{ color: palette.text }}>
                {line}
              </Text>
            ))}
            {!detail.item.actor.system && detail.item.actor.roles.length > 0 ? (
              <Text testID='manage-history-actor-roles' style={{ color: palette.muted }}>
                {rolesLabel(t, detail.item.actor.roles)}
              </Text>
            ) : null}
            {!detail.item.actor.system && personLines(detail.item.actor).length === 0 ? (
              <Text style={{ color: palette.muted }}>{h('unknownActor')}</Text>
            ) : null}
          </Field>

          {people(
            h('recipient'),
            detail.recipient,
            detail.recipient && !detail.recipient.hasAccount ? [h('noAccount')] : []
          )}
          {detail.recipient ? (
            <Field title={h('referredBy')} palette={palette}>
              {detail.recipient.referredBy ? (
                personLines(detail.recipient.referredBy).map((line) => (
                  <Text key={line} testID='manage-history-referrer' style={{ color: palette.text }}>
                    {line}
                  </Text>
                ))
              ) : (
                <Text style={{ color: palette.muted }}>{h('noReferrer')}</Text>
              )}
            </Field>
          ) : null}

          {detail.report ? (
            <Field title={h('airs')} palette={palette}>
              <Text style={{ color: palette.text }}>
                {h('amount', { amount: detail.report.amount.toLocaleString() })} ·{' '}
                {statusLabel(t, detail.report.status)}
              </Text>
              {detail.report.concept ? (
                <Text style={{ color: palette.text }}>{detail.report.concept}</Text>
              ) : null}
              {detail.report.documentNumber ? (
                <Text style={{ color: palette.muted }}>
                  {h('document', { number: detail.report.documentNumber })}
                </Text>
              ) : null}
              {detail.report.decisionKind ? (
                <Text style={{ color: palette.muted }}>
                  {h(`decision.${detail.report.decisionKind}`)}
                </Text>
              ) : null}
              {detail.report.decisionReason ? (
                <Text style={{ color: palette.muted }}>
                  {h('reason', { reason: detail.report.decisionReason })}
                </Text>
              ) : null}
              {detail.report.releasedAt ? (
                <Text style={{ color: palette.muted }}>
                  {h('releasedAt', { date: formatClientDate(detail.report.releasedAt) })}
                </Text>
              ) : null}
            </Field>
          ) : null}

          {detail.award ? (
            <Field title={h('award')} palette={palette}>
              <Text style={{ color: palette.text }}>{detail.award.title}</Text>
              {detail.award.eventName ? (
                <Text style={{ color: palette.muted }}>{detail.award.eventName}</Text>
              ) : null}
              {detail.award.nights !== null ? (
                <Text style={{ color: palette.muted }}>
                  {h('nights', { count: detail.award.nights })}
                </Text>
              ) : null}
            </Field>
          ) : null}

          {detail.grant ? (
            <Field title={h('grant')} palette={palette}>
              <Text style={{ color: palette.text }}>{statusLabel(t, detail.grant.status)}</Text>
              <Text style={{ color: palette.muted }}>{h(`source.${detail.grant.source}`)}</Text>
              {detail.grant.reference ? (
                <Text style={{ color: palette.muted }}>
                  {h('reference', { reference: detail.grant.reference })}
                </Text>
              ) : null}
              {detail.grant.note ? (
                <Text style={{ color: palette.muted }}>{detail.grant.note}</Text>
              ) : null}
              <Text style={{ color: palette.muted }}>
                {h('awardedAt', { date: formatClientDate(detail.grant.awardedAt) })}
              </Text>
              {detail.grant.claimedAt ? (
                <Text style={{ color: palette.muted }}>
                  {h('claimedAt', { date: formatClientDate(detail.grant.claimedAt) })}
                </Text>
              ) : null}
              {detail.grant.revokedAt ? (
                <Text style={{ color: palette.muted }}>
                  {h('revokedAt', { date: formatClientDate(detail.grant.revokedAt) })}
                </Text>
              ) : null}
            </Field>
          ) : null}

          {detail.code ? (
            <Field title={h('code')} palette={palette}>
              <Text style={{ color: palette.text }}>
                {detail.code.label ? `${detail.code.label} · ` : ''}…{detail.code.hint}
              </Text>
              <Text style={{ color: palette.muted }}>
                {h('redemptions', {
                  used: detail.code.redemptionCount,
                  max: detail.code.maxRedemptions,
                })}
              </Text>
              <Text style={{ color: palette.muted }}>
                {h('expiresAt', { date: formatClientDate(detail.code.expiresAt) })}
              </Text>
              {detail.code.createdByEmail ? (
                <Text style={{ color: palette.muted }}>
                  {h('createdBy', { email: detail.code.createdByEmail })}
                </Text>
              ) : null}
              {detail.code.revokedAt ? (
                <Text style={{ color: palette.muted }}>
                  {h('revokedAt', { date: formatClientDate(detail.code.revokedAt) })}
                </Text>
              ) : null}
              {detail.code.redemptions.map((redemption) => (
                <Text
                  key={`${redemption.redeemedAt}-${personLines(redemption.person).join()}`}
                  style={{ color: palette.text }}
                >
                  {formatClientDate(redemption.redeemedAt)} ·{' '}
                  {personLines(redemption.person).join(' · ') || h('unknownActor')}
                </Text>
              ))}
            </Field>
          ) : null}

          {detail.steps.length > 0 ? (
            <Field title={h('steps')} palette={palette}>
              {detail.steps.map((step, index) => (
                <View
                  key={`${step.action}-${step.occurredAt}-${index}`}
                  testID='manage-history-step'
                  style={[styles.step, { borderColor: palette.border }]}
                >
                  <Text style={{ color: palette.text, fontWeight: '700' }}>
                    {t(
                      `manage.report.history.stepActions.${stepKey(step.action)}`,
                      undefined,
                      step.action
                    )}
                  </Text>
                  <Text style={{ color: palette.muted }}>
                    {formatClientDate(step.occurredAt)} ·{' '}
                    {step.actor.system
                      ? h('system')
                      : personLines(step.actor).join(' · ') || h('unknownActor')}
                    {step.actor.system || step.actor.roles.length === 0
                      ? ''
                      : ` (${rolesLabel(t, step.actor.roles)})`}
                  </Text>
                  {step.reason ? (
                    <Text style={{ color: palette.muted }}>
                      {h('reason', { reason: step.reason })}
                    </Text>
                  ) : null}
                </View>
              ))}
            </Field>
          ) : null}
        </View>
      )}
    </View>
  );
}

function Field({
  title,
  palette,
  children,
}: {
  title: string;
  palette: ManageHistoryDetailProps['palette'];
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <View style={styles.field}>
      <Text style={[manageStyles.label, { color: palette.muted }]}>{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  field: { gap: 2 },
  step: { borderLeftWidth: 2, paddingLeft: 10, paddingVertical: 4, gap: 2 },
});
