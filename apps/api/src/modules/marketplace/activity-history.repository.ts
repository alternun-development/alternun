import { Inject, Injectable } from '@nestjs/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MarketplaceApiError } from './marketplace.errors';
import { MARKETPLACE_SUPABASE } from './marketplace.repository';
import type { OwnReportScope } from './activity-report.types';

type Row = Record<string, unknown>;

function failDatabase(): never {
  throw new MarketplaceApiError('MARKETPLACE_UNAVAILABLE', 'Marketplace storage is unavailable.');
}

function scopeIds(scope: OwnReportScope) {
  return {
    p_enterprise_id: 'projectId' in scope ? null : scope.enterpriseId,
    p_project_id: 'projectId' in scope ? scope.projectId : null,
  };
}

@Injectable()
export class ActivityHistoryRepository {
  constructor(@Inject(MARKETPLACE_SUPABASE) private readonly client: SupabaseClient) {}

  /** Raw JSON of marketplace_activity_history; null when the enterprise or project is not visible. */
  async list(
    includeTestnet: boolean,
    scope: OwnReportScope,
    limit: number,
    offset: number
  ): Promise<Row | null> {
    const { data, error } = (await this.client.rpc('marketplace_activity_history', {
      p_include_testnet: includeTestnet,
      ...scopeIds(scope),
      p_limit: limit,
      p_offset: offset,
    })) as { data: unknown; error: unknown };
    if (error) failDatabase();
    return data && typeof data === 'object' ? (data as Row) : null;
  }

  /** Raw JSON of marketplace_activity_history_item; null when the entry is not in the scope. */
  async item(entryId: string, includeTestnet: boolean, scope: OwnReportScope): Promise<Row | null> {
    const { data, error } = (await this.client.rpc('marketplace_activity_history_item', {
      p_entry_id: entryId,
      p_include_testnet: includeTestnet,
      ...scopeIds(scope),
    })) as { data: unknown; error: unknown };
    if (error) failDatabase();
    return data && typeof data === 'object' ? (data as Row) : null;
  }
}
