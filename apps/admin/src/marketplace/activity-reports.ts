import { marketplaceCopy } from './copy';
import type {
  ActivityReport,
  ActivityReportKpi,
  ActivityReportPeriod,
  ActivityReportScopeChoice,
  ActivityReportScopeOption,
  EmailListParse,
} from './activity-reports.types';

export const activityReportPath = '/v1/admin/reports/activity';
export const activityReportRecipientsPath = `${activityReportPath}/recipients`;
export const activityReportSendPath = `${activityReportPath}/send`;
export const activityReportScopesPath = `${activityReportPath}/scopes`;
export const activityReportPeriods: readonly ActivityReportPeriod[] = [7, 30, 90];
/** Same cap as the API. */
export const activityReportMaxRecipients = 20;

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function activityReportUrl(
  days: ActivityReportPeriod,
  scope: ActivityReportScopeChoice = { kind: 'platform' }
): string {
  const params = new URLSearchParams({ days: String(days) });
  if (scope.kind === 'enterprise') params.set('enterpriseId', scope.id);
  if (scope.kind === 'project') params.set('projectId', scope.id);
  return `${activityReportPath}?${params.toString()}`;
}

/** The scope as the send body carries it. */
export function scopeBody(scope: ActivityReportScopeChoice): {
  enterpriseId?: string;
  projectId?: string;
} {
  if (scope.kind === 'enterprise') return { enterpriseId: scope.id };
  if (scope.kind === 'project') return { projectId: scope.id };
  return {};
}

/** Value of the scope select: "platform", "enterprise:<id>" or "project:<id>". */
export function scopeValue(scope: ActivityReportScopeChoice): string {
  return scope.kind === 'platform' ? 'platform' : `${scope.kind}:${scope.id}`;
}

export function parseScopeValue(value: string): ActivityReportScopeChoice {
  const [kind, id] = value.split(':');
  return (kind === 'enterprise' || kind === 'project') && id ? { kind, id } : { kind: 'platform' };
}

export function scopeOptionLabel(option: ActivityReportScopeOption): string {
  return option.parent ? `${option.name} (${option.parent})` : option.name;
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
  const project = report.scope.kind === 'project';
  const kpis: ActivityReportKpi[] = [];
  if (t.people !== null) {
    kpis.push({ label: copy.people, value: withRecent(t.people, t.peopleRecent ?? 0) });
  }
  kpis.push(
    { label: copy.airsIssued, value: withRecent(t.airsIssued, t.airsIssuedRecent) },
    { label: copy.medals, value: withRecent(t.medalsAwarded, t.medalsAwardedRecent) }
  );
  if (!project) {
    kpis.push({ label: copy.enterpriseClients, value: formatCount(t.enterpriseClients) });
  }
  kpis.push(
    { label: copy.projectClients, value: formatCount(t.projectClients) },
    { label: copy.invitationsPending, value: formatCount(t.invitationsPending) }
  );
  if (!project) {
    kpis.push(
      {
        label: copy.codes,
        value: `${formatCount(t.codesRedeemed)} / ${formatCount(t.codesCreated)}`,
      },
      { label: copy.honorsPending, value: formatCount(t.honorsPending) }
    );
  }
  kpis.push({ label: copy.comments, value: formatCount(t.comments) });
  if (!project) {
    kpis.push(
      {
        label: copy.projects,
        value: `${formatCount(t.projectsPublished)} / ${formatCount(t.projects)}`,
      },
      {
        label: copy.enterprises,
        value: `${formatCount(t.enterprises)} (+${formatCount(t.subBrands)})`,
      }
    );
  }
  return kpis;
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
