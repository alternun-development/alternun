const assert = require('node:assert/strict');
const { createHmac, createSign, generateKeyPairSync } = require('node:crypto');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const Fastify = require('fastify');

const EXPECTED_ADMIN_ROLES = [
  'platform_owner',
  'internal_admin',
  'moderator',
  'partner_operator',
  'sub_admin',
  'partner_readonly',
  'project_moderator',
];
const AUTHENTIK_JWKS_URL = 'https://login.alternun.co/application/o/alternun-admin/jwks/';
const AUTHENTIK_ISSUER = 'https://login.alternun.co/application/o/alternun-admin/';
const AUTHENTIK_JWT_SIGNING_SECRET_ENV = ['AUTHENTIK', 'JWT', 'SIGNING', 'SECRET'].join('_');
const originalFetch = global.fetch;
const originalAdminAuthEnv = {
  ADMIN_AUTH_AUDIENCE: process.env.ADMIN_AUTH_AUDIENCE,
  ADMIN_AUTH_ISSUER: process.env.ADMIN_AUTH_ISSUER,
  ADMIN_AUTH_JWKS_URL: process.env.ADMIN_AUTH_JWKS_URL,
  AUTHENTIK_AUDIENCE: process.env.AUTHENTIK_AUDIENCE,
  AUTHENTIK_ISSUER: process.env.AUTHENTIK_ISSUER,
  AUTHENTIK_JWKS_URL: process.env.AUTHENTIK_JWKS_URL,
  AUTHENTIK_JWT_SIGNING_KEY: process.env.AUTHENTIK_JWT_SIGNING_KEY,
  AUTH_SESSION_SIGNING_KEY: process.env.AUTH_SESSION_SIGNING_KEY,
};
originalAdminAuthEnv[AUTHENTIK_JWT_SIGNING_SECRET_ENV] =
  process.env[AUTHENTIK_JWT_SIGNING_SECRET_ENV];
const rsaKeyPair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const rsaJwk = rsaKeyPair.publicKey.export({ format: 'jwk' });

function restoreAdminAuthEnv() {
  for (const [key, value] of Object.entries(originalAdminAuthEnv)) {
    if (value === undefined) {
      delete process.env[key];
      continue;
    }

    process.env[key] = value;
  }

  global.fetch = originalFetch;
}

test.afterEach(() => {
  restoreAdminAuthEnv();
});

function loadAdminAuthContract() {
  try {
    return require('../src/common/admin-auth/admin-auth.guard.ts');
  } catch (error) {
    if (error?.code === 'MODULE_NOT_FOUND') {
      return null;
    }

    throw error;
  }
}

function signAdminToken({
  signingKey = 'test-signing-key',
  issuer = 'https://login.alternun.co/application/o/alternun-admin/',
  audience = 'alternun-app',
  subject = 'partner-user-1',
  roles = ['partner_readonly'],
  organizationIds = ['partner-org-1'],
  tokenUse = 'access',
  expiresInSeconds = 60 * 15,
} = {}) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const payload = {
    iss: issuer,
    sub: subject,
    aud: audience,
    email: 'partner@example.com',
    email_verified: true,
    iat: issuedAt,
    nbf: issuedAt,
    exp: issuedAt + expiresInSeconds,
    roles,
    alternun_roles: roles,
    principal_id: subject,
    app_user_id: `${subject}-app-user`,
    token_use: tokenUse,
    organization_ids: organizationIds,
  };

  const encodedHeader = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString(
    'base64url'
  );
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', signingKey)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest('base64url');

  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

function signAuthentikAdminToken({
  audience = ['alternun-app', 'account'],
  issuer = AUTHENTIK_ISSUER,
  kid = 'alternun-admin-rsa',
  organizationIds = ['partner-org-1'],
  roles = ['partner_operator'],
  subject = 'partner-user-1',
  expiresInSeconds = 60 * 15,
  expiresAt,
  includeTokenUse = true,
  notBefore,
  includeNotBefore = true,
} = {}) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const payload = {
    iss: issuer,
    sub: subject,
    aud: audience,
    email: 'partner@example.com',
    email_verified: true,
    iat: issuedAt,
    ...(includeNotBefore ? { nbf: notBefore ?? issuedAt } : {}),
    exp: expiresAt ?? issuedAt + expiresInSeconds,
    roles,
    alternun_roles: roles,
    ...(includeTokenUse ? { token_use: 'access' } : {}),
    organization_ids: organizationIds,
  };
  const encodedHeader = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid })).toString(
    'base64url'
  );
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signer = createSign('RSA-SHA256');
  signer.update(`${encodedHeader}.${encodedPayload}`);
  signer.end();
  const signature = signer.sign(rsaKeyPair.privateKey, 'base64url');

  return `${encodedHeader}.${encodedPayload}.${signature}`;
}

function createAdminApi() {
  const adminAuth = loadAdminAuthContract();

  assert.ok(
    adminAuth,
    'Step 2 must provide src/common/admin-auth/admin-auth.guard.ts before admin routes can authorize requests'
  );
  assert.equal(typeof adminAuth.createAdminAuthGuard, 'function');
  assert.equal(typeof adminAuth.createIssuerJwtAdminVerifier, 'function');

  const guard = adminAuth.createAdminAuthGuard({
    expectedIssuer: 'https://login.alternun.co/application/o/alternun-admin/',
    expectedAudience: 'alternun-app',
    verifyAccessToken: adminAuth.createIssuerJwtAdminVerifier('test-signing-key'),
  });

  const app = Fastify();
  const withOrganizationScope = (permission) =>
    guard.requirePermission({
      permission,
      organizationId: (request) => request.params.organizationId,
    });

  app.get(
    '/admin/organizations/:organizationId/allowances',
    { preHandler: withOrganizationScope('allowances:read') },
    async () => ({ data: [] })
  );
  app.delete(
    '/admin/organizations/:organizationId/allowances/:allowanceId',
    { preHandler: withOrganizationScope('allowances:write') },
    async (_request, reply) => reply.code(204).send()
  );

  return app;
}

test('admin guard exposes only the canonical admin roles', () => {
  const adminAuth = loadAdminAuthContract();

  assert.ok(
    adminAuth,
    'Step 2 must provide src/common/admin-auth/admin-auth.guard.ts before admin roles can be enforced'
  );
  assert.deepEqual(adminAuth.ADMIN_ROLES, EXPECTED_ADMIN_ROLES);
});

test('marketplace lifecycle permissions remain exclusive to platform roles', () => {
  const adminAuth = loadAdminAuthContract();
  const makePrincipal = (role) => ({
    iss: 'issuer',
    aud: 'admin',
    sub: role,
    roles: [role],
    organizationIds: ['*'],
  });

  for (const permission of ['projects:publish', 'projects:pause', 'projects:archive']) {
    assert.equal(adminAuth.hasPermission(makePrincipal('platform_owner'), permission), true);
    assert.equal(adminAuth.hasPermission(makePrincipal('internal_admin'), permission), true);
    assert.equal(adminAuth.hasPermission(makePrincipal('partner_operator'), permission), false);
    assert.equal(adminAuth.hasPermission(makePrincipal('moderator'), permission), false);
    assert.equal(adminAuth.hasPermission(makePrincipal('sub_admin'), permission), false);
  }
});

test('marketplace permission matrix preserves role-specific enterprise, project, and media access', () => {
  const adminAuth = loadAdminAuthContract();
  const can = (role, permission) =>
    adminAuth.hasPermission(
      { iss: 'issuer', aud: 'admin', sub: role, roles: [role], organizationIds: ['scope-1'] },
      permission
    );

  assert.equal(can('platform_owner', 'enterprises:create'), true);
  assert.equal(can('internal_admin', 'enterprises:create'), true);
  assert.equal(can('partner_operator', 'enterprises:update'), true);
  assert.equal(can('partner_operator', 'enterprises:create'), false);
  assert.equal(can('moderator', 'projects:update'), true);
  assert.equal(can('moderator', 'project_media:write'), false);
  assert.equal(can('moderator', 'project_media:moderate'), true);
  assert.equal(can('sub_admin', 'projects:create'), false);
  assert.equal(can('sub_admin', 'project_media:write'), true);
  assert.equal(can('partner_readonly', 'projects:read'), true);
  assert.equal(can('partner_readonly', 'projects:update'), false);
  assert.equal(can('partner_readonly', 'activities:read'), true);
  assert.equal(can('partner_readonly', 'activities:write'), false);
  assert.equal(can('sub_admin', 'activities:write'), true);
  assert.equal(can('sub_admin', 'activities:publish'), false);
  assert.equal(can('partner_operator', 'activities:publish'), true);
  assert.equal(can('partner_readonly', 'completions:award'), false);
  assert.equal(can('sub_admin', 'completions:award'), false);
  assert.equal(can('sub_admin', 'completions:reject'), true);
  assert.equal(can('partner_operator', 'completions:award'), true);
  for (const role of EXPECTED_ADMIN_ROLES) {
    const canManageComments = role !== 'partner_readonly';
    assert.equal(can(role, 'comments:read'), canManageComments);
    assert.equal(can(role, 'comments:moderate'), canManageComments);
  }
  for (const permission of ['completions:create', 'completions:award', 'completions:reject']) {
    assert.equal(can('moderator', permission), false);
  }
  for (const role of EXPECTED_ADMIN_ROLES) {
    assert.equal(can(role, 'completions:reverse'), role === 'platform_owner');
  }
  for (const role of EXPECTED_ADMIN_ROLES) {
    const canManageParticipants = [
      'platform_owner',
      'internal_admin',
      'partner_operator',
      'sub_admin',
    ].includes(role);
    // Project moderators see a project's clients (read-only) in the app.
    assert.equal(
      can(role, 'participants:read'),
      canManageParticipants || role === 'project_moderator'
    );
    assert.equal(can(role, 'participants:manage'), canManageParticipants);
    assert.equal(can(role, 'airs_reports:submit'), canManageParticipants);
  }
  for (const role of EXPECTED_ADMIN_ROLES) {
    assert.equal(
      can(role, 'audit:read'),
      ['platform_owner', 'internal_admin', 'partner_operator', 'moderator'].includes(role)
    );
  }
  for (const role of EXPECTED_ADMIN_ROLES) {
    assert.equal(can(role, 'project_memberships:read'), true);
    // Sub admins assign and revoke only project moderators (enforced by the membership rules).
    assert.equal(
      can(role, 'project_memberships:assign'),
      ['platform_owner', 'internal_admin', 'partner_operator', 'sub_admin'].includes(role)
    );
    assert.equal(
      can(role, 'project_memberships:revoke'),
      ['platform_owner', 'internal_admin', 'partner_operator', 'sub_admin'].includes(role)
    );
    // The ally desk: project moderators give honor awards with a product, never typed Airs.
    assert.equal(
      can(role, 'honor_awards:grant'),
      [
        'platform_owner',
        'internal_admin',
        'partner_operator',
        'sub_admin',
        'project_moderator',
      ].includes(role)
    );
  }
});

test('partner_readonly admin receives 403 for an allowance mutation', async () => {
  const app = createAdminApi();

  try {
    const response = await app.inject({
      method: 'DELETE',
      url: '/admin/organizations/partner-org-1/allowances/allowance-1',
      headers: { authorization: `Bearer ${signAdminToken()}` },
    });

    assert.equal(response.statusCode, 403);
  } finally {
    await app.close();
  }
});

test('an authenticated non-admin token is rejected from an admin read route with 403', async () => {
  const app = createAdminApi();

  try {
    const response = await app.inject({
      method: 'GET',
      url: '/admin/organizations/partner-org-1/allowances',
      headers: {
        authorization: `Bearer ${signAdminToken({
          subject: 'regular-user-1',
          roles: ['authenticated'],
        })}`,
      },
    });

    assert.equal(response.statusCode, 403);
  } finally {
    await app.close();
  }
});

test('a verifier failure and wrong audience are rejected with 401 before an admin route runs', async () => {
  const app = createAdminApi();

  try {
    const invalidSignature = await app.inject({
      method: 'GET',
      url: '/admin/organizations/partner-org-1/allowances',
      headers: {
        authorization: `Bearer ${signAdminToken({ signingKey: 'wrong-signing-key' })}`,
      },
    });
    const wrongAudience = await app.inject({
      method: 'GET',
      url: '/admin/organizations/partner-org-1/allowances',
      headers: {
        authorization: `Bearer ${signAdminToken({ audience: 'mobile-app' })}`,
      },
    });

    assert.equal(invalidSignature.statusCode, 401);
    assert.equal(wrongAudience.statusCode, 401);
  } finally {
    await app.close();
  }
});

test('partner_operator can mutate only resources in its organization', async () => {
  const app = createAdminApi();

  try {
    const allowed = await app.inject({
      method: 'DELETE',
      url: '/admin/organizations/partner-org-1/allowances/allowance-1',
      headers: {
        authorization: `Bearer ${signAdminToken({
          subject: 'partner-operator-1',
          roles: ['partner_operator'],
        })}`,
      },
    });
    const crossOrganization = await app.inject({
      method: 'DELETE',
      url: '/admin/organizations/partner-org-2/allowances/allowance-1',
      headers: {
        authorization: `Bearer ${signAdminToken({
          subject: 'partner-operator-1',
          roles: ['partner_operator'],
        })}`,
      },
    });

    assert.equal(allowed.statusCode, 204);
    assert.equal(crossOrganization.statusCode, 403);
  } finally {
    await app.close();
  }
});

test('platform_owner can cross organization boundaries only with explicit wildcard scope', async () => {
  const app = createAdminApi();

  try {
    const response = await app.inject({
      method: 'DELETE',
      url: '/admin/organizations/partner-org-9/allowances/allowance-1',
      headers: {
        authorization: `Bearer ${signAdminToken({
          subject: 'platform-owner-1',
          roles: ['platform_owner'],
          organizationIds: ['*'],
        })}`,
      },
    });

    assert.equal(response.statusCode, 204);
  } finally {
    await app.close();
  }
});

test('resolveRuntimeOptions accepts RS256 Authentik tokens through the configured JWKS endpoint', async () => {
  const adminAuth = loadAdminAuthContract();

  assert.ok(adminAuth);
  process.env.ADMIN_AUTH_ISSUER = AUTHENTIK_ISSUER;
  process.env.ADMIN_AUTH_AUDIENCE = 'alternun-app';
  process.env.AUTHENTIK_JWKS_URL = AUTHENTIK_JWKS_URL;
  delete process.env.ADMIN_AUTH_JWKS_URL;
  delete process.env.AUTHENTIK_JWT_SIGNING_KEY;
  delete process.env.AUTHENTIK_JWT_SIGNING_SECRET;
  delete process.env.AUTH_SESSION_SIGNING_KEY;

  let fetchCount = 0;
  global.fetch = async (url) => {
    fetchCount += 1;
    assert.equal(url, AUTHENTIK_JWKS_URL);

    return new Response(
      JSON.stringify({
        keys: [
          {
            ...rsaJwk,
            alg: 'RS256',
            kid: 'alternun-admin-rsa',
            use: 'sig',
          },
        ],
      }),
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }
    );
  };

  const options = adminAuth.resolveRuntimeOptions();

  assert.ok(options, 'resolveRuntimeOptions should accept AUTHENTIK_JWKS_URL-backed verification');
  const principal = await adminAuth.authenticateAdminPrincipal(
    `Bearer ${signAuthentikAdminToken({ includeTokenUse: false })}`,
    options
  );

  assert.equal(fetchCount, 1);
  assert.deepEqual(principal, {
    iss: AUTHENTIK_ISSUER,
    aud: ['alternun-app', 'account'],
    sub: 'partner-user-1',
    roles: ['partner_operator'],
    organizationIds: ['partner-org-1'],
    email: 'partner@example.com',
    emailVerified: true,
  });
});

function useAuthentikJwks() {
  process.env.ADMIN_AUTH_ISSUER = AUTHENTIK_ISSUER;
  process.env.ADMIN_AUTH_JWKS_URL = AUTHENTIK_JWKS_URL;
  global.fetch = async () =>
    new Response(
      JSON.stringify({
        keys: [{ ...rsaJwk, alg: 'RS256', kid: 'alternun-admin-rsa', use: 'sig' }],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
}

// Authentik access tokens carry iss, sub, aud (the client id), exp and iat, but never nbf.
test('an Authentik access token without nbf is accepted', async () => {
  const adminAuth = loadAdminAuthContract();
  useAuthentikJwks();
  process.env.ADMIN_AUTH_AUDIENCE = 'alternun-admin';

  const principal = await adminAuth.authenticateAdminPrincipal(
    `Bearer ${signAuthentikAdminToken({
      audience: 'alternun-admin',
      includeNotBefore: false,
      includeTokenUse: false,
    })}`,
    adminAuth.resolveAdminRuntimeOptions()
  );

  assert.equal(principal?.sub, 'partner-user-1');
  assert.deepEqual(principal?.roles, ['partner_operator']);
});

test('an Authentik token whose nbf is in the future is rejected with 401', async () => {
  const adminAuth = loadAdminAuthContract();
  useAuthentikJwks();
  process.env.ADMIN_AUTH_AUDIENCE = 'alternun-app';

  await assert.rejects(
    adminAuth.authenticateAdminPrincipal(
      `Bearer ${signAuthentikAdminToken({ notBefore: Math.floor(Date.now() / 1000) + 600 })}`,
      adminAuth.resolveAdminRuntimeOptions()
    ),
    (error) => error?.getStatus?.() === 401
  );
});

test('an Authentik token that expires exactly now is rejected with 401', async () => {
  const adminAuth = loadAdminAuthContract();
  const originalDateNow = Date.now;
  const nowMilliseconds = 1_780_000_000_000;
  const nowSeconds = Math.floor(nowMilliseconds / 1000);

  try {
    Date.now = () => nowMilliseconds;
    process.env.ADMIN_AUTH_ISSUER = AUTHENTIK_ISSUER;
    process.env.ADMIN_AUTH_AUDIENCE = 'alternun-app';
    process.env.ADMIN_AUTH_JWKS_URL = AUTHENTIK_JWKS_URL;
    delete process.env.AUTHENTIK_JWKS_URL;
    delete process.env.AUTHENTIK_JWT_SIGNING_KEY;
    delete process.env.AUTHENTIK_JWT_SIGNING_SECRET;
    delete process.env.AUTH_SESSION_SIGNING_KEY;
    global.fetch = async () =>
      new Response(
        JSON.stringify({
          keys: [
            {
              ...rsaJwk,
              alg: 'RS256',
              kid: 'alternun-admin-rsa',
              use: 'sig',
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );

    const options = adminAuth.resolveRuntimeOptions();

    await assert.rejects(
      adminAuth.authenticateAdminPrincipal(
        `Bearer ${signAuthentikAdminToken({ expiresAt: nowSeconds })}`,
        options
      ),
      (error) => error?.getStatus?.() === 401
    );
  } finally {
    Date.now = originalDateNow;
  }
});

test('the production admin module registers guarded allowance routes in AppModule', () => {
  const controllerPath = join(__dirname, '../src/modules/admin/admin-allowances.controller.ts');
  const modulePath = join(__dirname, '../src/modules/admin/admin.module.ts');
  const appModulePath = join(__dirname, '../src/app.module.ts');

  assert.ok(
    existsSync(controllerPath),
    'Step 2 must register an actual admin allowance controller; the test-only Fastify route is not production protection'
  );
  assert.ok(existsSync(modulePath), 'Step 2 must provide an AdminModule for admin routes.');

  const controllerSource = readFileSync(controllerPath, 'utf8');
  const moduleSource = readFileSync(modulePath, 'utf8');
  const appModuleSource = readFileSync(appModulePath, 'utf8');

  assert.match(
    controllerSource,
    /@Controller\(\s*\{\s*path:\s*['"]admin\/organizations\/:organizationId\/allowances['"],\s*version:\s*['"]1['"]\s*\}\s*\)/
  );
  assert.match(controllerSource, /@UseGuards\(\s*AdminAuthGuard\s*\)/);
  assert.match(controllerSource, /@Delete\(\s*['"]:allowanceId['"]\s*\)/);
  assert.match(moduleSource, /controllers:\s*\[\s*AdminAllowancesController\s*\]/);
  assert.match(moduleSource, /providers:\s*\[\s*AdminAuthGuard\s*\]/);
  assert.match(
    appModuleSource,
    /import\s+\{\s*AdminModule\s*\}\s+from ['"].\/modules\/admin\/admin\.module['"]/
  );
  assert.match(appModuleSource, /AdminModule/);
});

test('dedicated admin JWT verification requires an Authentik JWKS configuration', () => {
  const adminAuth = loadAdminAuthContract();

  assert.ok(adminAuth, 'Step 2 must provide the dedicated admin-auth boundary');
  assert.equal(typeof adminAuth.resolveAdminJwtVerificationConfig, 'function');

  const dedicatedConfig = adminAuth.resolveAdminJwtVerificationConfig({
    ADMIN_AUTH_ISSUER: 'https://login.alternun.co/application/o/alternun-admin/',
    ADMIN_AUTH_AUDIENCE: 'alternun-app',
    ADMIN_AUTH_JWKS_URL: 'https://login.alternun.co/application/o/alternun-admin/jwks/',
    AUTHENTIK_ISSUER: 'https://login.alternun.co/application/o/alternun-mobile/',
    AUTHENTIK_CLIENT_ID: 'alternun-mobile',
    AUTHENTIK_JWT_SIGNING_KEY: 'legacy-shared-secret',
  });

  assert.deepEqual(dedicatedConfig, {
    issuer: 'https://login.alternun.co/application/o/alternun-admin/',
    audience: 'alternun-app',
    jwksUrl: 'https://login.alternun.co/application/o/alternun-admin/jwks/',
  });
});

test('dedicated admin JWT verification does not fall back to generic issuer, client, or HMAC configuration', () => {
  const adminAuth = loadAdminAuthContract();

  assert.ok(adminAuth, 'Step 2 must provide the dedicated admin-auth boundary');
  assert.equal(typeof adminAuth.resolveAdminJwtVerificationConfig, 'function');

  assert.equal(
    adminAuth.resolveAdminJwtVerificationConfig({
      AUTHENTIK_ISSUER: 'https://login.alternun.co/application/o/alternun-mobile/',
      AUTHENTIK_CLIENT_ID: 'alternun-mobile',
      AUTHENTIK_JWKS_URL: 'https://login.alternun.co/application/o/alternun-mobile/jwks/',
      AUTHENTIK_JWT_SIGNING_KEY: 'legacy-shared-secret',
      ADMIN_AUTH_AUDIENCE: 'alternun-app',
    }),
    null
  );

  assert.equal(
    adminAuth.resolveAdminJwtVerificationConfig({
      ADMIN_AUTH_ISSUER: 'https://login.alternun.co/application/o/alternun-admin/',
      ADMIN_AUTH_AUDIENCE: 'alternun-app',
      AUTHENTIK_JWT_SIGNING_KEY: 'legacy-shared-secret',
    }),
    null
  );
});

test('legacy admin roles are rejected at the dedicated admin boundary', async () => {
  const app = createAdminApi();

  try {
    for (const legacyRole of [
      'platform_admin',
      'support_admin',
      'read_only_admin',
      'partner_admin',
    ]) {
      const response = await app.inject({
        method: 'GET',
        url: '/admin/organizations/partner-org-1/allowances',
        headers: {
          authorization: `Bearer ${signAdminToken({ roles: [legacyRole] })}`,
        },
      });

      assert.equal(response.statusCode, 403, `${legacyRole} must not grant admin access`);
    }
  } finally {
    await app.close();
  }
});

test('Authentik group names and unknown roles in the token grant no admin access', async () => {
  const app = createAdminApi();

  try {
    for (const roles of [
      ['Alternun Moderator'],
      ['Alternun Sub Admin'],
      ['Alternun Platform Owner'],
      ['super_admin'],
      ['moderators'],
    ]) {
      const response = await app.inject({
        method: 'GET',
        url: '/admin/organizations/partner-org-1/allowances',
        headers: { authorization: `Bearer ${signAdminToken({ roles })}` },
      });

      assert.equal(response.statusCode, 403, `${roles.join(',')} must not grant admin access`);
    }
  } finally {
    await app.close();
  }
});

test('moderator and sub_admin role claims are read but unknown roles add no permission', async () => {
  const adminAuth = loadAdminAuthContract();
  const verify = adminAuth.createIssuerJwtAdminVerifier('test-signing-key');

  for (const role of ['moderator', 'sub_admin']) {
    const principal = await verify(`Bearer ${signAdminToken({ roles: [role] })}`);
    assert.deepEqual(principal.roles, [role]);
  }

  const mixed = await verify(
    `Bearer ${signAdminToken({ roles: ['sub_admin', 'Alternun Platform Owner', 'super_admin'] })}`
  );
  for (const permission of ['projects:publish', 'completions:award', 'completions:reverse']) {
    assert.equal(adminAuth.hasPermission(mixed, permission), false, permission);
    assert.equal(adminAuth.grantsGlobally(mixed, permission), false, permission);
  }
  assert.equal(adminAuth.grantsGlobally(mixed, 'project_media:write'), false);
});

test('the API example environment exposes a dedicated admin JWKS URL', () => {
  const environmentExample = readFileSync(join(__dirname, '../.env.example'), 'utf8');

  assert.match(environmentExample, /^ADMIN_AUTH_ISSUER=/m);
  assert.match(environmentExample, /^ADMIN_AUTH_AUDIENCE=/m);
  assert.match(environmentExample, /^ADMIN_AUTH_JWKS_URL=/m);
});

test('a project moderator moderates only within its memberships and never globally', () => {
  const adminAuth = loadAdminAuthContract();
  const principal = {
    iss: 'issuer',
    aud: 'admin',
    sub: 'project-moderator',
    roles: ['project_moderator'],
    organizationIds: [],
  };
  for (const permission of ['comments:moderate', 'project_media:moderate', 'projects:read']) {
    assert.equal(adminAuth.hasPermission(principal, permission), true, permission);
    // Scope must come from a membership: the role itself grants nothing globally.
    assert.equal(adminAuth.grantsGlobally(principal, permission), false, permission);
  }
  for (const permission of [
    'projects:update',
    'project_media:write',
    'project_memberships:assign',
    'completions:award',
    'enterprises:update',
  ]) {
    assert.equal(adminAuth.hasPermission(principal, permission), false, permission);
  }
});
