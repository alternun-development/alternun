import { marketplaceCopy } from './copy';
import type {
  ActivityReport,
  ActivityReportKpi,
  ActivityReportPeriod,
  EmailListParse,
} from './activity-reports.types';

export const activityReportPath = '/v1/admin/reports/activity';
export const activityReportRecipientsPath = `${activityReportPath}/recipients`;
export const activityReportSendPath = `${activityReportPath}/send`;
export const activityReportPeriods: readonly ActivityReportPeriod[] = [7, 30, 90];
/** Same cap as the API. */
export const activityReportMaxRecipients = 20;

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function activityReportUrl(days: ActivityReportPeriod): string {
  return `${activityReportPath}?days=${days}`;
}

/** Emails typed in one box, split by commas, semicolons, spaces or lines; once each. */
export function parseEmailList(value: string): EmailListParse {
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

/** Everyone who will get the report: chosen admins and typed emails, once each. */
export function reportRecipients(
  adminEmails: readonly string[],
  extraEmails: readonly string[]
): string[] {
  return Array.from(
    new Set<string>([...adminEmails, ...extraEmails].map((email) => email.toLowerCase()))
  );
}

export function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

/** "1,200 (+85)": the total, and what the period added when it added something. */
export function withRecent(total: number, recent: number): string {
  return recent > 0 ? `${formatCount(total)} (+${formatCount(recent)})` : formatCount(total);
}

export function activityReportKpis(report: ActivityReport): ActivityReportKpi[] {
  const t = report.totals;
  const copy = marketplaceCopy.reports.kpis;
  return [
    { label: copy.people, value: withRecent(t.people, t.peopleRecent) },
    { label: copy.airsIssued, value: withRecent(t.airsIssued, t.airsIssuedRecent) },
    { label: copy.medals, value: withRecent(t.medalsAwarded, t.medalsAwardedRecent) },
    { label: copy.enterpriseClients, value: formatCount(t.enterpriseClients) },
    { label: copy.projectClients, value: formatCount(t.projectClients) },
    { label: copy.invitationsPending, value: formatCount(t.invitationsPending) },
    {
      label: copy.codes,
      value: `${formatCount(t.codesRedeemed)} / ${formatCount(t.codesCreated)}`,
    },
    { label: copy.honorsPending, value: formatCount(t.honorsPending) },
    { label: copy.comments, value: formatCount(t.comments) },
    {
      label: copy.projects,
      value: `${formatCount(t.projectsPublished)} / ${formatCount(t.projects)}`,
    },
    {
      label: copy.enterprises,
      value: `${formatCount(t.enterprises)} (+${formatCount(t.subBrands)})`,
    },
  ];
}

function labelFor(labels: Readonly<Record<string, string>>, key: string): string {
  return Object.prototype.hasOwnProperty.call(labels, key) ? labels[key] ?? key : key;
}

export function airsSourceLabel(source: string): string {
  return labelFor(marketplaceCopy.reports.sources, source);
}

export function airsReportStatusLabel(status: string): string {
  return labelFor(marketplaceCopy.reports.reportStatuses, status);
}
