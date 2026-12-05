import { Injectable } from '@nestjs/common';
import type { AdminPrincipal } from '../../common/admin-auth/admin-auth.guard';
import { ActivityHistoryRepository } from './activity-history.repository';
import { assertOwnReport } from './activity-report.service';
import type { OwnReportScope } from './activity-report.types';
import type {
  ActivityHistoryActor,
  ActivityHistoryDetail,
  ActivityHistoryItem,
  ActivityHistoryKind,
  ActivityHistoryPage,
  ActivityHistoryPerson,
  ActivityHistoryRecipient,
} from './activity-history.types';
import { hidesTestnetOnly } from './marketplace-visibility';
import { marketplaceError } from './marketplace.errors';

export const ACTIVITY_HISTORY_PAGE_SIZE = 30;
export const ACTIVITY_HISTORY_MAX_PAGE_SIZE = 100;

type Row = Record<string, unknown>;

const KINDS: readonly ActivityHistoryKind[] = [
  'airs_sent',
  'honor_award_sent',
  'airs_approved',
  'airs_rejected',
  'airs_cancelled',
  'airs_reversed',
  'honor_award_granted',
  'honor_award_revoked',
  'code_created',
  'code_revoked',
];

function obj(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Row) : {};
}

function rows(value: unknown): Row[] {
  return Array.isArray(value)
    ? (value as unknown[]).filter((row): row is Row => Boolean(row) && typeof row === 'object')
    : [];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function numOrNull(value: unknown): number | null {
  const parsed = value === null || value === undefined ? NaN : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function mapPerson(value: unknown): ActivityHistoryPerson {
  const row = obj(value);
  return {
    email: textOrNull(row.email),
    name: textOrNull(row.name),
    username: textOrNull(row.username),
  };
}

function mapActor(value: unknown): ActivityHistoryActor {
  const row = obj(value);
  return {
    ...mapPerson(row),
    roles: Array.isArray(row.roles)
      ? row.roles.filter((r): r is string => typeof r === 'string')
      : [],
    system: row.system === true,
  };
}

function mapItem(value: unknown): ActivityHistoryItem {
  const row = obj(value);
  return {
    id: text(row.id),
    kind: KINDS.includes(row.kind as ActivityHistoryKind)
      ? (row.kind as ActivityHistoryKind)
      : 'airs_sent',
    occurredAt: text(row.occurredAt),
    actor: mapActor(row.actor),
    recipient: row.recipient ? mapPerson(row.recipient) : null,
    amount: numOrNull(row.amount),
    status: textOrNull(row.status),
    title: textOrNull(row.title),
    enterpriseName: textOrNull(row.enterpriseName),
    projectName: textOrNull(row.projectName),
  };
}

function mapRecipient(value: unknown): ActivityHistoryRecipient | null {
  // Only an object is a recipient: a JSON null or an array from the database is nobody.
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = obj(value);
  return {
    ...mapPerson(row),
    hasAccount: row.hasAccount === true,
    referredBy: row.referredBy ? mapPerson(row.referredBy) : null,
  };
}

export function mapActivityHistoryDetail(raw: Row): ActivityHistoryDetail {
  const report = raw.report ? obj(raw.report) : null;
  const award = raw.award ? obj(raw.award) : null;
  const grant = raw.grant ? obj(raw.grant) : null;
  const code = raw.code ? obj(raw.code) : null;
  return {
    item: mapItem(raw.item),
    recipient: mapRecipient(raw.recipient),
    report: report && {
      id: text(report.id),
      status: text(report.status),
      amount: numOrNull(report.amount) ?? 0,
      concept: text(report.concept),
      documentNumber: textOrNull(report.documentNumber),
      submittedAt: text(report.submittedAt),
      decisionKind: textOrNull(report.decisionKind),
      decisionReason: textOrNull(report.decisionReason),
      releasedAt: textOrNull(report.releasedAt),
    },
    award: award && {
      title: text(award.title),
      eventName: textOrNull(award.eventName),
      nights: numOrNull(award.nights),
    },
    grant: grant && {
      status: text(grant.status),
      source: text(grant.source),
      reference: textOrNull(grant.reference),
      note: textOrNull(grant.note),
      awardedAt: text(grant.awardedAt),
      claimedAt: textOrNull(grant.claimedAt),
      revokedAt: textOrNull(grant.revokedAt),
    },
    code: code && {
      hint: text(code.hint),
      label: textOrNull(code.label),
      maxRedemptions: numOrNull(code.maxRedemptions) ?? 0,
      redemptionCount: numOrNull(code.redemptionCount) ?? 0,
      expiresAt: text(code.expiresAt),
      revokedAt: textOrNull(code.revokedAt),
      createdByEmail: textOrNull(code.createdByEmail),
      redemptions: rows(code.redemptions).map((row) => ({
        redeemedAt: text(row.redeemedAt),
        person: mapPerson(row.person),
      })),
    },
    steps: rows(raw.steps).map((row) => ({
      action: text(row.action),
      occurredAt: text(row.occurredAt),
      actor: mapActor(row.actor),
      reason: textOrNull(row.reason),
    })),
  };
}

/** A page start and size that are whole numbers in range; anything else falls back to the first page. */
function pageWindow(offsetInput: unknown, limitInput: unknown): { offset: number; limit: number } {
  const offset = Number(offsetInput);
  const limit = Number(limitInput);
  return {
    offset: Number.isInteger(offset) && offset > 0 ? offset : 0,
    limit:
      Number.isInteger(limit) && limit > 0
        ? Math.min(limit, ACTIVITY_HISTORY_MAX_PAGE_SIZE)
        : ACTIVITY_HISTORY_PAGE_SIZE,
  };
}

/**
 * History of what happened in an enterprise or a project: Airs and honor awards sent and who sent
 * them, decisions, awards granted or revoked, claim codes. Read by the same people who read the
 * report of that enterprise or project.
 */
@Injectable()
export class ActivityHistoryService {
  constructor(private readonly repository: ActivityHistoryRepository) {}

  async list(
    principal: AdminPrincipal,
    scope: OwnReportScope,
    offsetInput?: unknown,
    limitInput?: unknown,
    env: Record<string, string | undefined> = process.env
  ): Promise<ActivityHistoryPage> {
    assertOwnReport(principal, scope);
    const { offset, limit } = pageWindow(offsetInput, limitInput);
    const raw = await this.repository.list(!hidesTestnetOnly(env), scope, limit, offset);
    if (!raw) marketplaceError('projectId' in scope ? 'PROJECT_NOT_FOUND' : 'ENTERPRISE_NOT_FOUND');
    const items = rows(raw.items).map(mapItem);
    return { items, hasMore: raw.hasMore === true, nextOffset: offset + items.length };
  }

  async detail(
    principal: AdminPrincipal,
    scope: OwnReportScope,
    entryId: string,
    env: Record<string, string | undefined> = process.env
  ): Promise<ActivityHistoryDetail> {
    assertOwnReport(principal, scope);
    const raw = await this.repository.item(entryId, !hidesTestnetOnly(env), scope);
    if (!raw) marketplaceError('ACTIVITY_HISTORY_ENTRY_NOT_FOUND');
    return mapActivityHistoryDetail(raw);
  }
}
