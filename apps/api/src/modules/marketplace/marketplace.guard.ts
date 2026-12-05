import { Injectable, SetMetadata, type CanActivate, type ExecutionContext } from '@nestjs/common';
import {
  grantsGlobally,
  hasPermission,
  rolesWithPermission,
  type AdminPermission,
  type AdminPrincipal,
  type FastifyAdminRequest,
} from '../../common/admin-auth/admin-auth.guard';
import { AdminAuthGuard } from '../../common/admin-auth/admin-auth.nest.guard';
import { marketplaceError } from './marketplace.errors';
import { MarketplaceAdminRepository } from './marketplace.repository';
import { actorFromPrincipal } from './marketplace.types';

const MARKETPLACE_AUTHORIZATION = 'marketplace:authorization';
const GLOBAL_ROLES = new Set(['platform_owner', 'internal_admin', 'moderator']);
type MarketplaceScope = 'none' | 'enterprise' | 'project';
interface MarketplaceAuthorizationMetadata {
  permission: AdminPermission;
  scope: MarketplaceScope;
}

export function RequireMarketplacePermission(
  permission: AdminPermission,
  scope: MarketplaceScope = 'none'
) {
  return SetMetadata(MARKETPLACE_AUTHORIZATION, {
    permission,
    scope,
  } satisfies MarketplaceAuthorizationMetadata);
}

@Injectable()
export class MarketplaceAdminGuard implements CanActivate {
  constructor(
    private readonly authentication: AdminAuthGuard,
    private readonly repository: MarketplaceAdminRepository
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    await this.authentication.canActivate(context);
    const request = context.switchToHttp().getRequest<FastifyAdminRequest>();
    const principal = await this.linkAppAccount(request.adminPrincipal!);
    request.adminPrincipal = principal;
    const metadata = Reflect.getMetadata(MARKETPLACE_AUTHORIZATION, context.getHandler()) as
      | MarketplaceAuthorizationMetadata
      | undefined;
    if (!metadata) return true;

    const params = (request.params ?? {}) as Record<string, string | undefined>;
    let enterpriseId: string | undefined;
    let projectId: string | undefined;
    if (metadata.scope === 'enterprise') {
      enterpriseId = params.enterpriseId ?? params.id;
    } else if (metadata.scope === 'project') {
      projectId = params.projectId ?? params.id;
      if (projectId) {
        const project = await this.repository.findProject(projectId);
        if (!project) marketplaceError('PROJECT_NOT_FOUND');
        enterpriseId = project.enterpriseId;
      }
    }

    const permissionGranted = hasPermission(principal, metadata.permission);
    let hasScope = true;
    if (permissionGranted && enterpriseId && !grantsGlobally(principal, metadata.permission)) {
      hasScope = await this.repository.actorHasScope(
        actorFromPrincipal(principal),
        principal.roles,
        enterpriseId,
        projectId ?? null,
        rolesWithPermission(principal, metadata.permission)
      );
    }
    if (!permissionGranted || !hasScope) {
      const reasonCode = !hasScope
        ? projectId
          ? 'PROJECT_SCOPE_DENIED'
          : 'ENTERPRISE_SCOPE_DENIED'
        : 'PERMISSION_DENIED';
      await this.repository.audit({
        actor: actorFromPrincipal(principal),
        action: 'authorization.denied',
        targetType: projectId ? 'project' : enterpriseId ? 'enterprise' : 'marketplace',
        enterpriseId,
        projectId,
        requestId: String(request.id ?? request.headers['x-request-id'] ?? 'unknown'),
        result: 'denied',
        reasonCode,
      });
      marketplaceError(reasonCode);
    }
    return true;
  }

  /**
   * A panel login (Authentik id) with a verified email acts as the app account with that email
   * when only the app account holds memberships, so a moderator named from the app can work here.
   * Global roles need no memberships.
   */
  private async linkAppAccount(principal: AdminPrincipal): Promise<AdminPrincipal> {
    if (principal.emailVerified !== true || !principal.email) return principal;
    if (principal.roles.some((role) => GLOBAL_ROLES.has(role))) return principal;
    const subject = await this.repository.linkedMemberSubject(
      principal.iss,
      principal.sub,
      principal.email
    );
    return subject ? { ...principal, sub: subject } : principal;
  }
}
