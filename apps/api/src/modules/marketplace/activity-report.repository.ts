import { Inject, Injectable } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MarketplaceApiError } from './marketplace.errors';
import { MARKETPLACE_SUPABASE } from './marketplace.repository';
import type { AdminActor } from './marketplace.types';
import type {
  ActivityReportRecipient,
  ActivityReportScope,
  ActivityReportScopeInput,
  ActivityReportScopeOption,
} from './activity-report.types';

type Row = Record<string, unknown>;

function failDatabase(): never {
  throw new MarketplaceApiError('MARKETPLACE_UNAVAILABLE', 'Marketplace storage is unavailable.');
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Title in the project's own language, then Spanish, then the slug. */
export function projectTitle(row: Row): string {
  const content = (row.content && typeof row.content === 'object' ? row.content : {}) as Record<
    string,
    { title?: unknown } | undefined
  >;
  const locale = text(row.default_locale);
  return text(locale ? content[locale]?.title : '') || text(content.es?.title) || text(row.slug);
}

@Injectable()
export class ActivityReportRepository {
  constructor(@Inject(MARKETPLACE_SUPABASE) private readonly client: SupabaseClient) {}

  /**
   * Raw JSON of marketplace_activity_report; the service maps it. Null when the chosen
   * enterprise or project does not exist or is not visible.
   */
  async report(
    since: string,
    includeTestnet: boolean,
    scope: ActivityReportScopeInput = {}
  ): Promise<Row | null> {
    const { data, error } = (await this.client.rpc('marketplace_activity_report', {
      p_since: since,
      p_include_testnet: includeTestnet,
      p_enterprise_id: scope.projectId ? null : scope.enterpriseId ?? null,
      p_project_id: scope.projectId ?? null,
    })) as { data: unknown; error: unknown };
    if (error) failDatabase();
    return data && typeof data === 'object' ? (data as Row) : null;
  }

  /** Enterprises and projects the console offers as report scopes, by name. */
  async scopes(includeTestnet: boolean): Promise<ActivityReportScopeOption[]> {
    const [enterprises, projects] = await Promise.all([
      this.client
        .from('enterprises')
        .select('id, display_name, parent_enterprise_id, testnet_only')
        .neq('status', 'archived'),
      this.client
        .from('projects')
        .select('id, slug, content, default_locale, testnet_only')
        .neq('status', 'archived'),
    ]);
    if (enterprises.error ?? projects.error) failDatabase();
    const visible = (row: Row) => includeTestnet || row.testnet_only !== true;
    const enterpriseRows = ((enterprises.data ?? []) as Row[]).filter(visible);
    const names = new Map(enterpriseRows.map((row) => [String(row.id), text(row.display_name)]));
    const byName = (a: ActivityReportScopeOption, b: ActivityReportScopeOption) =>
      a.name.localeCompare(b.name, 'es');
    return [
      ...enterpriseRows
        .map(
          (row): ActivityReportScopeOption => ({
            kind: 'enterprise',
            id: String(row.id),
            name: text(row.display_name),
            parent:
              typeof row.parent_enterprise_id === 'string'
                ? names.get(row.parent_enterprise_id) ?? null
                : null,
          })
        )
        .sort(byName),
      ...((projects.data ?? []) as Row[])
        .filter(visible)
        .map(
          (row): ActivityReportScopeOption => ({
            kind: 'project',
            id: String(row.id),
            name: projectTitle(row),
            parent: null,
          })
        )
        .sort(byName),
    ];
  }

  /** Active Alternun admins, offered as recipients. */
  async admins(): Promise<ActivityReportRecipient[]> {
    const { data, error } = await this.client
      .from('platform_admins')
      .select('email, role')
      .eq('is_active', true)
      .order('email');
    if (error) failDatabase();
    return ((data ?? []) as Array<{ email: unknown; role: unknown }>).map((row) => ({
      email: String(row.email ?? '').toLowerCase(),
      role: String(row.role ?? ''),
    }));
  }

  async auditSent(
    actor: AdminActor,
    scope: ActivityReportScope,
    metadata: { days: number; recipients: string[]; sent: number; failed: number },
    requestId?: string
  ): Promise<void> {
    const { error } = await this.client.from('admin_audit_log').insert({
      actor_issuer: actor.issuer,
      actor_subject: actor.subject,
      actor_roles: actor.roles,
      action: 'activity_report.sent',
      target_type: 'activity_report',
      enterprise_id: scope.kind === 'enterprise' ? scope.id : null,
      project_id: scope.kind === 'project' ? scope.id : null,
      request_id: requestId ?? null,
      result: 'allowed',
      metadata: { ...metadata, scope: scope.kind },
    });
    if (error) failDatabase();
  }
}
