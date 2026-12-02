import { Inject, Injectable } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MarketplaceApiError } from './marketplace.errors';
import { MARKETPLACE_SUPABASE } from './marketplace.repository';
import type { AdminActor } from './marketplace.types';
import type { ActivityReportRecipient } from './activity-report.types';

function failDatabase(): never {
  throw new MarketplaceApiError('MARKETPLACE_UNAVAILABLE', 'Marketplace storage is unavailable.');
}

@Injectable()
export class ActivityReportRepository {
  constructor(@Inject(MARKETPLACE_SUPABASE) private readonly client: SupabaseClient) {}

  /** Raw JSON of marketplace_activity_report; the service maps it. */
  async report(since: string, includeTestnet: boolean): Promise<Record<string, unknown>> {
    const { data, error } = (await this.client.rpc('marketplace_activity_report', {
      p_since: since,
      p_include_testnet: includeTestnet,
    })) as { data: unknown; error: unknown };
    if (error || !data || typeof data !== 'object') failDatabase();
    return data as Record<string, unknown>;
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
    metadata: { days: number; recipients: string[]; sent: number; failed: number },
    requestId?: string
  ): Promise<void> {
    const { error } = await this.client.from('admin_audit_log').insert({
      actor_issuer: actor.issuer,
      actor_subject: actor.subject,
      actor_roles: actor.roles,
      action: 'activity_report.sent',
      target_type: 'activity_report',
      request_id: requestId ?? null,
      result: 'allowed',
      metadata,
    });
    if (error) failDatabase();
  }
}
