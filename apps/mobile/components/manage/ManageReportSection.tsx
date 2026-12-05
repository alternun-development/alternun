import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CLIENT_PAGE_SIZES, ClientPageSummary, pageOf } from './ClientPager';
import { ManageField } from './ManageField';
import { ManageHistorySection } from './ManageHistorySection';
import { manageStyles } from './styles';
import type { ManageReportSectionProps } from './types';
import type { EnterpriseReport, EnterpriseReportPeriod } from '../../utils/enterpriseManage';
import { DirectoryPagination } from '../marketplace/DirectoryControls';
import { pluralKey } from '../marketplace/publicDisplay';

export const REPORT_PERIODS: readonly EnterpriseReportPeriod[] = [7, 30, 90];
/** Same cap as the API. */
export const REPORT_MAX_RECIPIENTS = 20;

const SUBTABS = ['summary', 'history'] as const;

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const KNOWN_ERRORS = new Set([
  'ACTIVITY_REPORT_EMAIL_UNAVAILABLE',
  'ACTIVITY_REPORT_EMAIL_INVALID',
  'ACTIVITY_REPORT_TOO_MANY_RECIPIENTS',
]);

/** Emails typed in one box, split by commas, semicolons, spaces or lines; once each. */
export function parseEmails(value: string): { emails: string[]; invalid: string[] } {
  const items = Array.from(
    new Set<string>(
      value
        .split(/[\s,;]+/)
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean)
    )
  );
  return {
    emails: items.filter((item) => EMAIL_PATTERN.test(item)),
    invalid: items.filter((item) => !EMAIL_PATTERN.test(item)),
  };
}

function count(value: number): string {
  return value.toLocaleString();
}

/** "120 (+8)": the total, and what the period added when it added something. */
function withRecent(total: number, recent: number): string {
  return recent > 0 ? `${count(total)} (+${count(recent)})` : count(total);
}

/** The numbers the app shows; the email adds the detail. */
export function reportKpis(report: EnterpriseReport): Array<{ key: string; value: string }> {
  const t = report.totals;
  // A project has no venues, codes or awards of its own: its clients are the project's.
  if (report.scope.kind === 'project') {
    return [
      { key: 'airs', value: withRecent(t.airsIssued, t.airsIssuedRecent) },
      { key: 'medals', value: withRecent(t.medalsAwarded, t.medalsAwardedRecent) },
      { key: 'clients', value: count(t.projectClients) },
      { key: 'invitations', value: count(t.invitationsPending) },
    ];
  }
  return [
    { key: 'airs', value: withRecent(t.airsIssued, t.airsIssuedRecent) },
    { key: 'medals', value: withRecent(t.medalsAwarded, t.medalsAwardedRecent) },
    { key: 'clients', value: count(t.enterpriseClients) },
    { key: 'projectClients', value: count(t.projectClients) },
    { key: 'invitations', value: count(t.invitationsPending) },
    { key: 'codes', value: `${count(t.codesRedeemed)} / ${count(t.codesCreated)}` },
    { key: 'honors', value: count(t.honorsPending) },
    { key: 'projects', value: `${count(t.projectsPublished)} / ${count(t.projects)}` },
  ];
}

function errorKey(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && KNOWN_ERRORS.has(code)
    ? `manage.report.errors.${code}`
    : 'manage.report.errors.send';
}

/**
 * "Report" tab of an enterprise (with its sub-brands and the projects it owns) or of a project.
 * "Summary" has its activity as counts and a form to email it to its team or to other people;
 * "History" lists each action done, with who did it and who got it.
 */
export function ManageReportSection({
  kind,
  client,
  palette,
  t,
}: ManageReportSectionProps): React.JSX.Element {
  const [subtab, setSubtab] = useState<(typeof SUBTABS)[number]>('summary');
  const [days, setDays] = useState<EnterpriseReportPeriod>(30);
  const [report, setReport] = useState<EnterpriseReport | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [team, setTeam] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [teamPage, setTeamPage] = useState(1);
  const [teamPageSize, setTeamPageSize] = useState<number>(CLIENT_PAGE_SIZES[0]);
  const [extraText, setExtraText] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ sent: string[]; failed: string[] } | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    // A slower answer for an earlier period must not replace the one chosen now.
    let current = true;
    setReport(null);
    setLoadError(false);
    client
      .getReport(days)
      .then((next) => {
        if (current) setReport(next);
      })
      .catch(() => {
        if (current) setLoadError(true);
      });
    return () => {
      current = false;
    };
  }, [client, days]);

  useEffect(() => {
    client
      .listTeam()
      .then((members) =>
        setTeam(
          Array.from(
            new Set<string>(
              members
                .filter((member) => member.status === 'active' && member.memberEmail)
                .map((member) => String(member.memberEmail).toLowerCase())
            )
          )
        )
      )
      .catch(() => setTeam([]));
  }, [client]);

  // What is chosen stays chosen across pages; the pages only keep a long team from stretching the card.
  const {
    pageItems: teamItems,
    pageCount: teamPageCount,
    currentPage,
  } = pageOf(team, teamPage, teamPageSize);
  const extra = parseEmails(extraText);
  const recipients = Array.from(new Set<string>([...chosen, ...extra.emails]));
  const tooMany = recipients.length > REPORT_MAX_RECIPIENTS;
  // Only once the numbers on screen are the period's: that is what the email carries.
  const canSend =
    report !== null && recipients.length > 0 && extra.invalid.length === 0 && !tooMany && !sending;

  function toggle(email: string): void {
    setChosen((current) =>
      current.includes(email) ? current.filter((item) => item !== email) : [...current, email]
    );
  }

  async function send(): Promise<void> {
    setSending(true);
    setResult(null);
    setSendError(null);
    try {
      setResult(await client.sendReport(days, recipients));
    } catch (error) {
      setSendError(errorKey(error));
    } finally {
      setSending(false);
    }
  }

  const tabs = (
    <View accessibilityRole='tablist' style={manageStyles.row}>
      {SUBTABS.map((key) => {
        const selected = key === subtab;
        return (
          <Pressable
            key={key}
            testID={`enterprise-report-subtab-${key}`}
            accessibilityRole='tab'
            accessibilityState={{ selected }}
            onPress={() => setSubtab(key)}
            style={[
              styles.chip,
              { borderColor: selected ? palette.primary : palette.border },
              selected && { backgroundColor: palette.mist },
            ]}
          >
            <Text style={{ color: selected ? palette.primaryDeep : palette.muted }}>
              {t(`manage.report.subtabs.${key}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  if (subtab === 'history') {
    return (
      <View style={styles.root}>
        {tabs}
        <ManageHistorySection kind={kind} client={client} palette={palette} t={t} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {tabs}
      <Text style={[manageStyles.muted, { color: palette.muted }]}>
        {t(`manage.report.intro.${kind}`)}
      </Text>

      <View style={[manageStyles.card, { borderColor: palette.border }]}>
        <View accessibilityRole='radiogroup' style={manageStyles.row}>
          <Text style={[manageStyles.label, { color: palette.muted }]}>
            {t('manage.report.period')}
          </Text>
          {REPORT_PERIODS.map((period) => {
            const selected = period === days;
            return (
              <Pressable
                key={period}
                testID={`enterprise-report-period-${period}`}
                accessibilityRole='radio'
                accessibilityState={{ selected }}
                onPress={() => setDays(period)}
                style={[
                  styles.chip,
                  { borderColor: selected ? palette.primary : palette.border },
                  selected && { backgroundColor: palette.mist },
                ]}
              >
                <Text style={{ color: selected ? palette.primaryDeep : palette.muted }}>
                  {t('manage.report.periodOption', { days: period })}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {loadError ? (
          <Text testID='enterprise-report-error' style={manageStyles.error}>
            {t('manage.report.errors.load')}
          </Text>
        ) : !report ? (
          <Text style={[manageStyles.muted, { color: palette.muted }]}>
            {t('manage.report.loading')}
          </Text>
        ) : (
          <View testID='enterprise-report-kpis' style={styles.kpis}>
            {report.production ? null : (
              <Text style={[manageStyles.muted, { color: palette.muted }]}>
                {t('manage.report.testnet')}
              </Text>
            )}
            {reportKpis(report).map((kpi) => (
              <View key={kpi.key} style={[styles.kpi, { borderColor: palette.border }]}>
                <Text style={[styles.kpiLabel, { color: palette.muted }]}>
                  {t(`manage.report.kpis.${kpi.key}`)}
                </Text>
                <Text
                  testID={`enterprise-report-kpi-${kpi.key}`}
                  style={[styles.kpiValue, { color: palette.text }]}
                >
                  {kpi.value}
                </Text>
              </View>
            ))}
            <Text style={[manageStyles.muted, { color: palette.muted }]}>
              {t(`manage.report.detail.${kind}`)}
            </Text>
          </View>
        )}
      </View>

      <View style={[manageStyles.card, { borderColor: palette.border }]}>
        <Text style={[manageStyles.sectionTitle, { color: palette.text }]}>
          {t('manage.report.sendTitle')}
        </Text>
        <Text style={[manageStyles.label, { color: palette.muted }]}>
          {t('manage.report.team')}
        </Text>
        {team.length === 0 ? (
          <Text style={[manageStyles.muted, { color: palette.muted }]}>
            {t('manage.report.noTeam')}
          </Text>
        ) : (
          teamItems.map((email) => {
            const checked = chosen.includes(email);
            return (
              <Pressable
                key={email}
                testID={`enterprise-report-team-${email}`}
                accessibilityRole='checkbox'
                accessibilityState={{ checked, disabled: sending }}
                disabled={sending}
                onPress={() => toggle(email)}
                style={styles.check}
              >
                <View
                  style={[
                    styles.box,
                    { borderColor: checked ? palette.primary : palette.border },
                    checked && { backgroundColor: palette.primary },
                  ]}
                />
                <Text style={{ color: palette.text }}>{email}</Text>
              </Pressable>
            );
          })
        )}
        {team.length > CLIENT_PAGE_SIZES[0] ? (
          <>
            <ClientPageSummary
              idPrefix='enterprise-report-team'
              total={team.length}
              page={currentPage}
              pageSize={teamPageSize}
              onPageSize={(size) => {
                setTeamPageSize(size);
                setTeamPage(1);
              }}
              rangeKey='manage.report.teamPager.range'
              palette={palette}
              t={t}
            />
            <DirectoryPagination
              idPrefix='enterprise-report-team'
              label={t('manage.report.teamPagination')}
              page={currentPage}
              pageCount={teamPageCount}
              palette={palette}
              t={t}
              onChange={setTeamPage}
            />
          </>
        ) : null}
        <ManageField
          label={t('manage.report.extra')}
          value={extraText}
          onChange={setExtraText}
          palette={palette}
          multiline
          editable={!sending}
          keyboardType='email-address'
          testID='enterprise-report-extra'
        />
        <Text style={[manageStyles.muted, { color: palette.muted }]}>
          {t('manage.report.extraHint')}
        </Text>
        {extra.invalid.length > 0 ? (
          <Text style={manageStyles.error}>
            {t('manage.report.invalid', { emails: extra.invalid.join(', ') })}
          </Text>
        ) : null}
        {tooMany ? (
          <Text style={manageStyles.error}>
            {t('manage.report.tooMany', { max: REPORT_MAX_RECIPIENTS })}
          </Text>
        ) : null}
        <Pressable
          testID='enterprise-report-send'
          accessibilityRole='button'
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          onPress={() => void send()}
          style={[
            manageStyles.primaryButton,
            { backgroundColor: palette.primaryDeep, opacity: canSend ? 1 : 0.5 },
          ]}
        >
          <Text style={manageStyles.primaryButtonText}>
            {sending
              ? t('manage.report.sending')
              : recipients.length === 0
              ? t('manage.report.choose')
              : t(pluralKey('manage.report.send', recipients.length), {
                  count: recipients.length,
                })}
          </Text>
        </Pressable>
        {result ? (
          <View testID='enterprise-report-result' accessibilityLiveRegion='polite'>
            {result.sent.length > 0 ? (
              <Text style={{ color: palette.primaryDeep }}>
                {t(pluralKey('manage.report.sent', result.sent.length), {
                  count: result.sent.length,
                })}
              </Text>
            ) : null}
            {result.failed.length > 0 ? (
              <Text style={manageStyles.error}>
                {t('manage.report.failed', { emails: result.failed.join(', ') })}
              </Text>
            ) : null}
          </View>
        ) : null}
        {sendError ? (
          <Text testID='enterprise-report-send-error' style={manageStyles.error}>
            {t(sendError)}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  kpis: { gap: 8 },
  kpi: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    borderBottomWidth: 1,
    paddingVertical: 6,
  },
  kpiLabel: { fontSize: 13, flexShrink: 1 },
  kpiValue: { fontSize: 15, fontWeight: '800' },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  box: { width: 18, height: 18, borderRadius: 5, borderWidth: 2 },
});
