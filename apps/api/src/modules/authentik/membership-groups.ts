import type { SupabaseClient } from '@supabase/supabase-js';
import { AUTHENTIK_GROUP_BY_ROLE } from '../marketplace/authentik-group-sync';
import type {
  AuthentikGroupRole,
  AuthentikGroupSync,
  AuthentikGroupSyncStatus,
} from '../marketplace/authentik-group-sync.types';

function isGroupRole(role: unknown): role is AuthentikGroupRole {
  return (
    typeof role === 'string' && Object.prototype.hasOwnProperty.call(AUTHENTIK_GROUP_BY_ROLE, role)
  );
}

/** Admin roles of the active memberships held by the app account(s) with this verified email. */
export async function membershipRolesForEmail(
  client: SupabaseClient,
  email: string
): Promise<AuthentikGroupRole[]> {
  const users = await client
    .from('users')
    .select('id')
    .eq('email_verified', true)
    .ilike(
      'email',
      email.trim().replace(/[\\%_]/g, (match) => `\\${match}`)
    )
    .limit(5);
  if (users.error) throw new Error(users.error.message);
  const userIds = ((users.data ?? []) as Array<{ id?: unknown }>)
    .map((row) => (typeof row.id === 'string' ? row.id : ''))
    .filter(Boolean);
  if (userIds.length === 0) return [];

  const memberships = await client
    .from('project_memberships')
    .select('role')
    .eq('status', 'active')
    .in('member_user_id', userIds);
  if (memberships.error) throw new Error(memberships.error.message);
  const roles: AuthentikGroupRole[] = [];
  for (const row of (memberships.data ?? []) as Array<{ role?: unknown }>) {
    if (isGroupRole(row.role) && !roles.includes(row.role)) roles.push(row.role);
  }
  return roles;
}

/**
 * A new Authentik account joins the groups of the memberships its email already holds, so a person
 * named from the app before having an Authentik account can still open the admin panel.
 */
export async function addMembershipGroups(
  dependencies: {
    rolesForEmail: (email: string) => Promise<AuthentikGroupRole[]>;
    groupSync: AuthentikGroupSync;
  },
  email: string
): Promise<AuthentikGroupSyncStatus[]> {
  const roles = await dependencies.rolesForEmail(email);
  const results: AuthentikGroupSyncStatus[] = [];
  for (const role of roles) results.push(await dependencies.groupSync.add(email, role));
  return results;
}
