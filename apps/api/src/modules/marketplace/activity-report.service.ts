import { Inject, Injectable, Logger } from '@nestjs/common';
import { hasPermission, type AdminPrincipal } from '../../common/admin-auth/admin-auth.guard';
import { renderActivityReportEmail } from './activity-report-email';
import { ActivityReportRepository } from './activity-report.repository';
import type {
  ActivityReport,
  ActivityReportAmount,
  ActivityReportEmailSender,
  ActivityReportEnterprise,
  ActivityReportPeriod,
  ActivityReportProject,
  ActivityReportRecipient,
  ActivityReportScope,
  ActivityReportScopeInput,
  ActivityReportScopeKind,
  ActivityReportScopeOption,
  ActivityReportSendInput,
  ActivityReportSendResult,
  OwnReportScope,
  OwnReportSendInput,
} from './activity-report.types';
import { hidesTestnetOnly } from './marketplace-visibility';
import { MarketplaceApiError, marketplaceError } from './marketplace.errors';
import { actorFromPrincipal } from './marketplace.types';

export const ACTIVITY_REPORT_EMAIL_SENDER = Symbol('ACTIVITY_REPORT_EMAIL_SENDER');
export const ACTIVITY_REPORT_PERIODS: readonly ActivityReportPeriod[] = [7, 30, 90];
export const ACTIVITY_REPORT_MAX_RECIPIENTS = 20;

const DAY_MS = 24 * 60 * 60 * 1000;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCOPE_KINDS: readonly ActivityReportScopeKind[] = ['platform', 'enterprise', 'project'];

type Row = Record<string, unknown>;

/** The "recent" window: 30 days when not given, otherwise one of the offered periods. */
export function activityReportPeriod(value: unknown): ActivityReportPeriod {
  if (value === undefined || value === null || value === '') return 30;
  const days = Number(value);
  if (!ACTIVITY_REPORT_PERIODS.includes(days as ActivityReportPeriod)) {
    marketplaceError('ACTIVITY_REPORT_PERIOD_INVALID', 'Choose a period of 7, 30 or 90 days.');
  }
  return days as ActivityReportPeriod;
}

/** Chosen admins plus typed emails, once each, lowercased; refuses bad or too many emails. */
export function activityReportRecipients(
  adminEmails: readonly string[] = [],
  extraEmails: readonly string[] = []
): string[] {
  const emails = Array.from(
    new Set<string>(
      [...adminEmails, ...extraEmails].map((email) => email.trim().toLowerCase()).filter(Boolean)
    )
  );
  const invalid = emails.filter((email) => email.length > 254 || !EMAIL_PATTERN.test(email));
  if (invalid.length > 0) {
    marketplaceError('ACTIVITY_REPORT_EMAIL_INVALID', 'Check the recipient emails.', { invalid });
  }
  if (emails.length === 0) {
    marketplaceError('ACTIVITY_REPORT_RECIPIENTS_REQUIRED', 'Choose at least one recipient.');
  }
  if (emails.length > ACTIVITY_REPORT_MAX_RECIPIENTS) {
    marketplaceError('ACTIVITY_REPORT_TOO_MANY_RECIPIENTS', 'Too many recipients.', {
      max: ACTIVITY_REPORT_MAX_RECIPIENTS,
    });
  }
  return emails;
}

/** One enterprise or one project (the project wins when both come), or the whole platform. */
export function activityReportScope(
  input: ActivityReportScopeInput = {}
): ActivityReportScopeInput {
  for (const id of [input.enterpriseId, input.projectId]) {
    if (id !== undefined && id !== null && id !== '' && !UUID_PATTERN.test(String(id))) {
      marketplaceError('ACTIVITY_REPORT_SCOPE_INVALID', 'Choose an enterprise or a project.');
    }
  }
  if (input.projectId) return { projectId: input.projectId };
  return input.enterpriseId ? { enterpriseId: input.enterpriseId } : {};
}

/** Only the enterprise's or project's own admins (and global admins) read and send its report. */
export function assertOwnReport(principal: AdminPrincipal, scope: OwnReportScope): void {
  if (hasPermission(principal, 'own_reports:send')) return;
  marketplaceError('projectId' in scope ? 'PROJECT_SCOPE_DENIED' : 'ENTERPRISE_SCOPE_DENIED');
}

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function numOrNull(value: unknown): number | null {
  return value === null || value === undefined ? null : num(value);
}

function mapScope(value: unknown): ActivityReportScope {
  const row = (value && typeof value === 'object' ? value : {}) as Row;
  const kind = SCOPE_KINDS.includes(row.kind as ActivityReportScopeKind)
    ? (row.kind as ActivityReportScopeKind)
    : 'platform';
  return { kind, id: textOrNull(row.id), name: textOrNull(row.name) };
}

function rows(value: unknown): Row[] {
  return Array.isArray(value)
    ? (value.filter((row) => row && typeof row === 'object') as Row[])
    : [];
}

function amounts(value: unknown, key: 'source' | 'status', count: 'entries' | 'count') {
  return rows(value).map(
    (row): ActivityReportAmount => ({
      key: text(row[key]),
      count: num(row[count]),
      airs: num(row.airs),
    })
  );
}

function mapProject(row: Row): ActivityReportProject {
  return {
    id: text(row.id),
    slug: text(row.slug),
    title: text(row.title) || text(row.slug),
    status: text(row.status),
    owner: textOrNull(row.owner),
    allies: Array.isArray(row.allies)
      ? row.allies.filter((a): a is string => typeof a === 'string')
      : [],
    clients: num(row.clients),
    clientsRecent: num(row.clientsRecent),
    invitationsPending: num(row.invitationsPending),
    airsReports: num(row.airsReports),
    airsReportsPending: num(row.airsReportsPending),
    airsReleased: num(row.airsReleased),
    airsReleasedRecent: num(row.airsReleasedRecent),
    medalsAwarded: num(row.medalsAwarded),
    medalsAwardedRecent: num(row.medalsAwardedRecent),
    comments: num(row.comments),
    commentsPending: num(row.commentsPending),
  };
}

function mapEnterprise(row: Row): ActivityReportEnterprise {
  return {
    id: text(row.id),
    slug: text(row.slug),
    name: text(row.name) || text(row.slug),
    status: text(row.status),
    parent: textOrNull(row.parent),
    projects: num(row.projects),
    team: num(row.team),
    clients: num(row.clients),
    clientsRecent: num(row.clientsRecent),
    honorAwards: num(row.honorAwards),
    honorsGiven: num(row.honorsGiven),
    honorsGivenRecent: num(row.honorsGivenRecent),
    airsThroughHonors: num(row.airsThroughHonors),
    codesCreated: num(row.codesCreated),
    codesRedeemed: num(row.codesRedeemed),
  };
}

export function mapActivityReport(
  raw: Row,
  periodDays: ActivityReportPeriod,
  production: boolean
): ActivityReport {
  const t = (raw.totals && typeof raw.totals === 'object' ? raw.totals : {}) as Row;
  return {
    generatedAt: text(raw.generatedAt),
    since: text(raw.since),
    periodDays,
    production,
    scope: mapScope(raw.scope),
    totals: {
      people: numOrNull(t.people),
      peopleRecent: numOrNull(t.peopleRecent),
      airsIssued: num(t.airsIssued),
      airsIssuedRecent: num(t.airsIssuedRecent),
      airsBySource: amounts(t.airsBySource, 'source', 'entries'),
      airsReportsByStatus: amounts(t.airsReportsByStatus, 'status', 'count'),
      medalsAwarded: num(t.medalsAwarded),
      medalsAwardedRecent: num(t.medalsAwardedRecent),
      honorsPending: num(t.honorsPending),
      projectClients: num(t.projectClients),
      enterpriseClients: num(t.enterpriseClients),
      invitationsPending: num(t.invitationsPending),
      codesCreated: num(t.codesCreated),
      codesRedeemed: num(t.codesRedeemed),
      comments: num(t.comments),
      projects: num(t.projects),
      projectsPublished: num(t.projectsPublished),
      enterprises: num(t.enterprises),
      subBrands: num(t.subBrands),
    },
    projects: rows(raw.projects).map(mapProject),
    enterprises: rows(raw.enterprises).map(mapEnterprise),
  };
}

/**
 * Activity report of the marketplace. Alternun admins see and send it from the console for the
 * whole platform, one enterprise or one project; enterprise admins send their own enterprise's
 * report from the app.
 */
@Injectable()
export class ActivityReportService {
  private readonly logger = new Logger(ActivityReportService.name);

  constructor(
    private readonly repository: ActivityReportRepository,
    @Inject(ACTIVITY_REPORT_EMAIL_SENDER) private readonly emailSender: ActivityReportEmailSender
  ) {}

  async preview(
    daysInput?: unknown,
    scopeInput: ActivityReportScopeInput = {},
    env: Record<string, string | undefined> = process.env,
    now: Date = new Date()
  ): Promise<ActivityReport> {
    const days = activityReportPeriod(daysInput);
    const scope = activityReportScope(scopeInput);
    // Production leaves out the projects and enterprises kept for testnet.
    const production = hidesTestnetOnly(env);
    const since = new Date(now.getTime() - days * DAY_MS).toISOString();
    const raw = await this.repository.report(since, !production, scope);
    if (!raw) marketplaceError(scope.projectId ? 'PROJECT_NOT_FOUND' : 'ENTERPRISE_NOT_FOUND');
    return mapActivityReport(raw, days, production);
  }

  scopes(
    env: Record<string, string | undefined> = process.env
  ): Promise<ActivityReportScopeOption[]> {
    return this.repository.scopes(!hidesTestnetOnly(env));
  }

  recipients(): Promise<ActivityReportRecipient[]> {
    return this.repository.admins();
  }

  /** Console: any scope, to the chosen admins and typed emails. */
  async send(
    principal: AdminPrincipal,
    input: ActivityReportSendInput,
    requestId?: string,
    env: Record<string, string | undefined> = process.env
  ): Promise<ActivityReportSendResult> {
    const recipients = activityReportRecipients(input.adminEmails, input.extraEmails);
    const report = await this.preview(
      input.days,
      { enterpriseId: input.enterpriseId, projectId: input.projectId },
      env
    );
    return this.deliver(principal, report, recipients, requestId, env);
  }

  /**
   * App: an admin's own enterprise (with its sub-brands and the projects it owns) or own project.
   * The caller resolved the principal for that same enterprise or project.
   */
  async ownReport(
    principal: AdminPrincipal,
    scope: OwnReportScope,
    daysInput?: unknown,
    env: Record<string, string | undefined> = process.env
  ): Promise<ActivityReport> {
    assertOwnReport(principal, scope);
    return this.preview(daysInput, scope, env);
  }

  async sendOwnReport(
    principal: AdminPrincipal,
    scope: OwnReportScope,
    input: OwnReportSendInput,
    requestId?: string,
    env: Record<string, string | undefined> = process.env
  ): Promise<ActivityReportSendResult> {
    assertOwnReport(principal, scope);
    const recipients = activityReportRecipients([], input.emails);
    const report = await this.preview(input.days, scope, env);
    return this.deliver(principal, report, recipients, requestId, env);
  }

  private async deliver(
    principal: AdminPrincipal,
    report: ActivityReport,
    recipients: string[],
    requestId: string | undefined,
    env: Record<string, string | undefined>
  ): Promise<ActivityReportSendResult> {
    const email = renderActivityReportEmail(report);
    const sent: string[] = [];
    const failed: string[] = [];
    // One email per person, so no recipient sees the others' addresses.
    for (const to of recipients) {
      try {
        const result = await this.emailSender({ to, email }, env);
        if (result.skipped) {
          marketplaceError('ACTIVITY_REPORT_EMAIL_UNAVAILABLE', 'Email is not available.');
        }
        (result.sent ? sent : failed).push(to);
      } catch (error) {
        if (error instanceof MarketplaceApiError) throw error;
        this.logger.warn(`Activity report email failed: ${(error as Error).message}`);
        failed.push(to);
      }
    }
    await this.repository.auditSent(
      actorFromPrincipal(principal),
      report.scope,
      { days: report.periodDays, recipients, sent: sent.length, failed: failed.length },
      requestId
    );
    return { sent, failed };
  }
}
