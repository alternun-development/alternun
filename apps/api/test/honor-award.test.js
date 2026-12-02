const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const { MarketplaceApiError } = require('../src/modules/marketplace/marketplace.errors.ts');
const {
  HonorAwardService,
  checkRecipeInput,
  normalizeRecipeInput,
} = require('../src/modules/marketplace/honor-award.service.ts');
const {
  mapHonorAwardCatalogItem,
  mapHonorAwardView,
} = require('../src/modules/marketplace/honor-award.repository.ts');
const { checkMedalHonorRecipe } = require('../src/modules/marketplace/medal.service.ts');

const RECIPE_ID = '50000000-0000-4000-8000-000000000001';
const GRANT_ID = '60000000-0000-4000-8000-000000000001';
const ENTERPRISE_ID = '70000000-0000-4000-8000-000000000001';
const PROJECT_ID = '20000000-0000-4000-8000-000000000001';

function principal(role) {
  return {
    iss: 'issuer',
    aud: 'admin',
    sub: `${role}-subject`,
    roles: [role],
    organizationIds: ['*'],
  };
}

function code(expected) {
  return (error) => error instanceof MarketplaceApiError && error.code === expected;
}

function recipe(overrides = {}) {
  return {
    id: RECIPE_ID,
    kind: 'medal',
    tier: 'gold',
    audience: 'user',
    title: 'Manglar Verde',
    isActive: true,
    projectId: null,
    partnerEnterpriseId: null,
    ...overrides,
  };
}

function build({ recipes = [recipe()], users = {}, enterprises = {}, claimable = true } = {}) {
  const calls = { audits: [], created: [], grants: [], claims: [], listed: [] };
  const repository = {
    listRecipes: async () => recipes,
    findRecipe: async (id) => recipes.find((item) => item.id === id) ?? null,
    createRecipe: async (input) => {
      calls.created.push(input);
      return { ...recipe(), ...input, id: RECIPE_ID };
    },
    updateRecipe: async (id, input) => ({ ...recipes.find((item) => item.id === id), ...input }),
    listGrantsForRecipe: async () => [],
    findGrant: async () => ({ id: GRANT_ID, status: 'pending', enterpriseId: null }),
    revokeGrant: async () => ({ id: GRANT_ID, status: 'revoked', enterpriseId: null }),
    insertGrant: async (grant) => {
      calls.grants.push(grant);
      return {
        id: GRANT_ID,
        recipeId: grant.recipeId,
        recipientType: grant.recipientType,
        userId: grant.userId ?? null,
        enterpriseId: grant.enterpriseId ?? null,
        status: 'pending',
      };
    },
    claimGrant: async (grantId, owner) => {
      calls.claims.push([grantId, owner]);
      return claimable;
    },
    findView: async (grantId) => ({ id: grantId, status: 'claimed' }),
    listViews: async (owner, claimedOnly) => {
      calls.listed.push([owner, claimedOnly]);
      return [];
    },
    findUserIdByEmail: async (email) => users[email] ?? null,
    findVerifiedEmail: async (userId) =>
      Object.keys(users).find((email) => users[email] === userId) ?? null,
    findEnterprise: async (by) => {
      const key = by.id ?? by.slug;
      return enterprises[key] ?? null;
    },
    projectExists: async (id) => id === PROJECT_ID,
  };
  const adminRepository = {
    audit: async (entry) => calls.audits.push(entry),
    allowedHosts: async () => ['images.example.test'],
  };
  return { service: new HonorAwardService(repository, adminRepository), calls };
}

test('recipe input is trimmed, blank optional text becomes null and limits are enforced', () => {
  const normalized = normalizeRecipeInput({
    title: '  Manglar Verde ',
    purpose: '   ',
    venueName: ' Club ',
    eventDates: ' Noviembre 21 y 22 - 2026 ',
  });
  assert.equal(normalized.title, 'Manglar Verde');
  assert.equal(normalized.purpose, null);
  assert.equal(normalized.venueName, 'Club');
  assert.equal(normalized.eventDates, 'Noviembre 21 y 22 - 2026');

  assert.throws(() => checkRecipeInput({ title: '' }), code('HONOR_AWARD_INPUT_INVALID'));
  assert.throws(() => checkRecipeInput({ tier: 'platinum' }), code('HONOR_AWARD_INPUT_INVALID'));
  assert.throws(() => checkRecipeInput({ eventYear: 1999 }), code('HONOR_AWARD_INPUT_INVALID'));
  assert.throws(() => checkRecipeInput({ airsAmount: -1 }), code('HONOR_AWARD_INPUT_INVALID'));
  assert.throws(
    () => checkRecipeInput({ eventDates: 'x'.repeat(81) }),
    code('HONOR_AWARD_INPUT_INVALID')
  );
  assert.doesNotThrow(() =>
    checkRecipeInput({ title: 'Ok', tier: 'bronze', eventYear: 2026, airsAmount: 5 })
  );
});

test('only medal managers can handle honor award recipes, and denials are audited', async () => {
  const { service, calls } = build();
  await assert.rejects(
    service.listRecipes(principal('enterprise_admin'), 'req-1'),
    code('PERMISSION_DENIED')
  );
  assert.equal(calls.audits[0].result, 'denied');
  assert.equal((await service.listRecipes(principal('internal_admin'), 'req-2')).length, 1);
});

test('creating a recipe checks the linked project and image host, then audits it', async () => {
  const { service, calls } = build();
  await assert.rejects(
    service.createRecipe(principal('internal_admin'), 'req', { title: 'X', projectId: 'missing' }),
    code('PROJECT_NOT_FOUND')
  );
  await assert.rejects(
    service.createRecipe(principal('internal_admin'), 'req', {
      title: 'X',
      badgeImageUrl: 'https://elsewhere.test/medal.png',
    }),
    code('MEDIA_HOST_NOT_ALLOWED')
  );
  const created = await service.createRecipe(principal('internal_admin'), 'req', {
    title: ' Manglar Verde ',
    projectId: PROJECT_ID,
    badgeImageUrl: 'https://images.example.test/medal.png',
  });
  assert.equal(calls.created[0].title, 'Manglar Verde');
  assert.equal(created.id, RECIPE_ID);
  assert.equal(calls.audits.at(-1).action, 'honor_award_recipe.created');
});

test('granting matches the recipe audience and finds the person by account email', async () => {
  const { service, calls } = build({ users: { 'ada@example.com': 'user-1' } });
  await assert.rejects(
    service.grant(principal('internal_admin'), 'req', RECIPE_ID, {
      recipientType: 'enterprise',
      enterpriseId: ENTERPRISE_ID,
    }),
    code('HONOR_AWARD_AUDIENCE_MISMATCH')
  );
  await assert.rejects(
    service.grant(principal('internal_admin'), 'req', RECIPE_ID, {
      recipientType: 'user',
      email: 'nobody@example.com',
    }),
    code('HONOR_AWARD_RECIPIENT_NOT_FOUND')
  );
  const grant = await service.grant(principal('internal_admin'), 'req', RECIPE_ID, {
    recipientType: 'user',
    email: ' ADA@example.com ',
  });
  assert.equal(grant.userId, 'user-1');
  assert.equal(calls.grants[0].recipientType, 'user');
  assert.equal(calls.audits.at(-1).action, 'honor_award.granted');
});

test('retired recipes cannot be granted; enterprise recipes go to enterprises', async () => {
  const retired = build({ recipes: [recipe({ isActive: false })] });
  await assert.rejects(
    retired.service.grant(principal('internal_admin'), 'req', RECIPE_ID, {
      recipientType: 'user',
      email: 'ada@example.com',
    }),
    code('HONOR_AWARD_NOT_CLAIMABLE')
  );

  const { service } = build({
    recipes: [recipe({ audience: 'enterprise' })],
    enterprises: { [ENTERPRISE_ID]: { id: ENTERPRISE_ID, slug: 'swing', status: 'active' } },
  });
  const grant = await service.grant(principal('internal_admin'), 'req', RECIPE_ID, {
    recipientType: 'enterprise',
    enterpriseId: ENTERPRISE_ID,
  });
  assert.equal(grant.enterpriseId, ENTERPRISE_ID);
});

test('claiming only works on a pending award of the same owner', async () => {
  const ok = build();
  const view = await ok.service.claim({ userId: 'user-1' }, GRANT_ID);
  assert.equal(view.status, 'claimed');
  assert.deepEqual(ok.calls.claims[0], [GRANT_ID, { userId: 'user-1' }]);

  const taken = build({ claimable: false });
  await assert.rejects(
    taken.service.claim({ userId: 'user-2' }, GRANT_ID),
    code('HONOR_AWARD_NOT_CLAIMABLE')
  );
});

test('the legacy catalog lists active medals for people the person does not hold', async () => {
  const held = { recipe: { id: RECIPE_ID } };
  const other = { recipe: { id: 'recipe-2' }, project: null, partner: null };
  const { service } = build();
  service.repository.listUserCatalog = async () => [{ recipe: { id: RECIPE_ID } }, other];
  service.repository.listViews = async (owner, claimedOnly) => {
    assert.deepEqual([owner, claimedOnly], [{ userId: 'user-1' }, false]);
    return [held];
  };
  assert.deepEqual(await service.listCatalogForUser('user-1'), [other]);
});

test('catalog items keep published projects and hide the others', () => {
  const row = (status) => ({
    id: RECIPE_ID,
    kind: 'medal',
    audience: 'user',
    title: 'Manglar Verde',
    is_active: true,
    project: { id: PROJECT_ID, slug: 'batis', status, default_locale: 'es', content: {} },
    partner: null,
  });
  assert.equal(mapHonorAwardCatalogItem(row('published')).project.slug, 'batis');
  assert.equal(mapHonorAwardCatalogItem(row('draft')).project, null);
  assert.equal('id' in mapHonorAwardCatalogItem(row('draft')), false);
  assert.equal(mapHonorAwardCatalogItem(row('draft')).recipe.title, 'Manglar Verde');
});

test('enterprise pages only show claimed awards of active enterprises', async () => {
  const { service, calls } = build({
    enterprises: {
      swing: { id: ENTERPRISE_ID, slug: 'swing', status: 'active' },
      paused: { id: 'x', slug: 'paused', status: 'paused' },
    },
  });
  await service.listPublicForEnterprise('swing');
  assert.deepEqual(calls.listed[0], [{ enterpriseId: ENTERPRISE_ID }, true]);
  await assert.rejects(service.listPublicForEnterprise('paused'), code('ENTERPRISE_NOT_FOUND'));
});

test('a project medal can only link to an existing recipe for people', async () => {
  const audiences = { [RECIPE_ID]: 'user', other: 'enterprise' };
  const audienceOf = async (id) => audiences[id] ?? null;
  await checkMedalHonorRecipe(undefined, audienceOf);
  await checkMedalHonorRecipe(RECIPE_ID, audienceOf);
  await assert.rejects(checkMedalHonorRecipe('missing', audienceOf), code('HONOR_AWARD_NOT_FOUND'));
  await assert.rejects(
    checkMedalHonorRecipe('other', audienceOf),
    code('HONOR_AWARD_AUDIENCE_MISMATCH')
  );
});

test('award views carry the recipe, the project title and the ally, without admin fields', () => {
  const view = mapHonorAwardView({
    id: GRANT_ID,
    status: 'pending',
    awarded_at: '2026-10-30T00:00:00Z',
    claimed_at: null,
    recipe: {
      id: RECIPE_ID,
      kind: 'medal',
      tier: 'silver',
      audience: 'user',
      title: 'Manglar Verde',
      airs_amount: 10,
      is_active: true,
      sort_order: 1,
      project: {
        id: PROJECT_ID,
        slug: 'fundacion-batis',
        default_locale: 'es',
        content: {
          es: {
            title: 'Fundación Batis',
            location: 'Puerto Colombia, Atlántico',
            description: 'Bosque de mangle rojo.',
          },
        },
      },
      partner: [
        {
          id: ENTERPRISE_ID,
          slug: 'swing',
          display_name: 'Swing Golf',
          logo_url: null,
          logo_blurhash: 'LEHV6nWB2yk8pyo0adR*.7kCMdnj',
        },
      ],
    },
  });
  assert.equal(view.recipe.tier, 'silver');
  assert.equal(view.recipe.airsAmount, 10);
  assert.equal('isActive' in view.recipe, false);
  assert.deepEqual(view.project, {
    id: PROJECT_ID,
    slug: 'fundacion-batis',
    title: 'Fundación Batis',
    location: 'Puerto Colombia, Atlántico',
    description: 'Bosque de mangle rojo.',
  });
  assert.equal(view.partner.displayName, 'Swing Golf');
  assert.equal(view.partner.logoBlurhash, 'LEHV6nWB2yk8pyo0adR*.7kCMdnj');
});

test('the honor awards migration keeps its tables away from client roles', () => {
  const sql = fs
    .readFileSync(
      path.resolve(__dirname, '../../../supabase/migrations/20261114_0001_honor_awards.sql'),
      'utf8'
    )
    .toLowerCase();
  for (const table of ['honor_award_recipes', 'honor_award_grants']) {
    assert.ok(sql.includes(`alter table public.${table} enable row level security`));
    assert.ok(sql.includes(`revoke all on table public.${table} from public, anon, authenticated`));
  }
  assert.ok(
    sql.includes(
      'revoke all on function public.user_medal_honor_award() from public, anon, authenticated'
    )
  );
  assert.ok(sql.includes('security definer'));
});

const { normalizeReference } = require('../src/modules/marketplace/honor-award.service.ts');

function allyBuild({ recipes = [], users = {}, partnerGrants = [], subBrands = {} } = {}) {
  const calls = { audits: [], grants: [], partnerLookups: [], clients: [] };
  const repository = {
    findRecipe: async (id) => recipes.find((item) => item.id === id) ?? null,
    listSubBrandIds: async (enterpriseId) => subBrands[enterpriseId] ?? [],
    listRecipesForPartner: async (enterpriseIds) =>
      recipes.filter(
        (item) => enterpriseIds.includes(item.partnerEnterpriseId) && item.audience === 'user'
      ),
    listPartnerGrantsForUser: async (enterpriseIds) => {
      calls.partnerLookups.push(enterpriseIds);
      return partnerGrants;
    },
    findUserIdByEmail: async (email) => users[email] ?? null,
    recordEnterpriseClient: async (input) => calls.clients.push(input),
    insertGrant: async (grant) => {
      calls.grants.push(grant);
      return {
        id: GRANT_ID,
        recipeId: grant.recipeId,
        userId: grant.userId,
        reference: grant.reference,
      };
    },
  };
  const adminRepository = {
    audit: async (entry) => calls.audits.push(entry),
    allowedHosts: async () => [],
  };
  return { service: new HonorAwardService(repository, adminRepository), calls };
}

const HOTEL = recipe({
  id: 'hotel-1',
  partnerEnterpriseId: ENTERPRISE_ID,
  title: 'Taybo Santa Marta',
});

test('references are trimmed, blank ones dropped and long ones refused', () => {
  assert.equal(normalizeReference('  RES-100 '), 'RES-100');
  assert.equal(normalizeReference('   '), null);
  assert.equal(normalizeReference(undefined), null);
  assert.throws(() => normalizeReference('x'.repeat(81)), code('HONOR_AWARD_INPUT_INVALID'));
});

test('art presets are short lowercase keys', () => {
  assert.equal(normalizeRecipeInput({ artPreset: ' Golf_Mangrove ' }).artPreset, 'golf_mangrove');
  assert.equal(normalizeRecipeInput({ artPreset: '  ' }).artPreset, null);
  assert.throws(
    () => checkRecipeInput({ artPreset: 'golf mangrove!' }),
    code('HONOR_AWARD_INPUT_INVALID')
  );
  assert.doesNotThrow(() => checkRecipeInput({ artPreset: 'coast' }));
});

test('an ally gives its own honor award for a stay, with the reservation as reference', async () => {
  const { service, calls } = allyBuild({
    recipes: [HOTEL],
    users: { 'ada@example.com': 'user-1' },
  });
  const grant = await service.grantFromEnterprise(
    principal('partner_operator'),
    'req',
    ENTERPRISE_ID,
    {
      recipeId: 'hotel-1',
      email: ' Ada@Example.com ',
      reference: ' RES-100 ',
    }
  );
  assert.deepEqual(grant, { kind: 'grant', grantId: GRANT_ID });
  assert.equal(calls.grants[0].userId, 'user-1');
  assert.equal(calls.grants[0].reference, 'RES-100');
  assert.equal(calls.audits.at(-1).enterpriseId, ENTERPRISE_ID);
  assert.equal(calls.audits.at(-1).action, 'honor_award.granted');
  assert.deepEqual(calls.clients, [
    {
      enterpriseId: ENTERPRISE_ID,
      email: 'ada@example.com',
      userId: 'user-1',
      name: null,
      source: 'desk',
      projectId: HOTEL.projectId,
    },
  ]);
});

test('an ally cannot give honor awards of another ally, retired ones or without permission', async () => {
  const other = recipe({ id: 'other', partnerEnterpriseId: 'someone-else' });
  const retired = { ...HOTEL, id: 'retired', isActive: false };
  const { service } = allyBuild({
    recipes: [other, retired],
    users: { 'ada@example.com': 'user-1' },
  });
  const input = { email: 'ada@example.com' };
  await assert.rejects(
    service.grantFromEnterprise(principal('partner_operator'), 'req', ENTERPRISE_ID, {
      ...input,
      recipeId: 'other',
    }),
    code('HONOR_AWARD_NOT_FOUND')
  );
  await assert.rejects(
    service.grantFromEnterprise(principal('partner_operator'), 'req', ENTERPRISE_ID, {
      ...input,
      recipeId: 'retired',
    }),
    code('HONOR_AWARD_NOT_CLAIMABLE')
  );
  await assert.rejects(
    service.grantFromEnterprise(principal('partner_readonly'), 'req', ENTERPRISE_ID, {
      ...input,
      recipeId: 'hotel-1',
    }),
    code('PERMISSION_DENIED')
  );
});

test('the guest lookup counts the ally honor awards a person holds', async () => {
  const { service } = allyBuild({
    users: { 'ada@example.com': 'user-1' },
    partnerGrants: [
      { recipeId: 'hotel-1', title: 'Taybo Santa Marta' },
      { recipeId: 'hotel-1', title: 'Taybo Santa Marta' },
      { recipeId: 'hotel-2', title: 'Taybo Medellín' },
    ],
  });
  const summary = await service.guestSummary(
    principal('partner_operator'),
    'req',
    ENTERPRISE_ID,
    'ADA@example.com'
  );
  assert.equal(summary.found, true);
  assert.equal(summary.total, 3);
  assert.deepEqual(
    summary.byRecipe.map((item) => [item.recipeId, item.count]),
    [
      ['hotel-1', 2],
      ['hotel-2', 1],
    ]
  );
  const unknown = await service.guestSummary(
    principal('partner_operator'),
    'req',
    ENTERPRISE_ID,
    'nobody@example.com'
  );
  assert.deepEqual(unknown, { found: false, total: 0, byRecipe: [] });
});

test('the ally lists only its active honor awards for people', async () => {
  const { service } = allyBuild({
    recipes: [HOTEL, recipe({ id: 'x', partnerEnterpriseId: 'other' })],
  });
  const recipes = await service.listGrantableForEnterprise(
    principal('partner_operator'),
    'req',
    ENTERPRISE_ID
  );
  assert.deepEqual(
    recipes.map((item) => item.id),
    ['hotel-1']
  );
});

const BEACH_ID = '70000000-0000-4000-8000-000000000002';
const BEACH = recipe({ id: 'beach-1', partnerEnterpriseId: BEACH_ID, title: 'Taybo Beach' });

test("a main enterprise's desk also gives the honor awards of its sub-brands", async () => {
  const other = recipe({ id: 'other', partnerEnterpriseId: 'someone-else' });
  const { service, calls } = allyBuild({
    recipes: [HOTEL, BEACH, other],
    users: { 'ada@example.com': 'user-1' },
    subBrands: { [ENTERPRISE_ID]: [BEACH_ID] },
  });
  const operator = principal('partner_operator');
  const grantable = await service.listGrantableForEnterprise(operator, 'req', ENTERPRISE_ID);
  assert.deepEqual(
    grantable.map((item) => item.id),
    ['hotel-1', 'beach-1']
  );

  const grant = await service.grantFromEnterprise(operator, 'req', ENTERPRISE_ID, {
    recipeId: 'beach-1',
    email: 'ada@example.com',
    reference: 'RES-7',
  });
  assert.deepEqual(grant, { kind: 'grant', grantId: GRANT_ID });
  assert.equal(calls.grants[0].recipeId, 'beach-1');
  await assert.rejects(
    service.grantFromEnterprise(operator, 'req', ENTERPRISE_ID, {
      recipeId: 'other',
      email: 'ada@example.com',
    }),
    code('HONOR_AWARD_NOT_FOUND')
  );

  await service.guestSummary(operator, 'req', ENTERPRISE_ID, 'ada@example.com');
  assert.deepEqual(calls.partnerLookups, [[ENTERPRISE_ID, BEACH_ID]]);
});

test("a sub-brand's own desk gives only its own honor awards, never its parent's", async () => {
  const { service } = allyBuild({
    recipes: [HOTEL, BEACH],
    users: { 'ada@example.com': 'user-1' },
    subBrands: { [ENTERPRISE_ID]: [BEACH_ID] },
  });
  const operator = principal('partner_operator');
  const grantable = await service.listGrantableForEnterprise(operator, 'req', BEACH_ID);
  assert.deepEqual(
    grantable.map((item) => item.id),
    ['beach-1']
  );
  await assert.rejects(
    service.grantFromEnterprise(operator, 'req', BEACH_ID, {
      recipeId: 'hotel-1',
      email: 'ada@example.com',
    }),
    code('HONOR_AWARD_NOT_FOUND')
  );
});

test('a sub-brand page and its medals hide with its parent', async (t) => {
  withStage(t, 'production');
  const parent = { id: ENTERPRISE_ID, slug: 'hoteles-taybo', status: 'active', testnetOnly: true };
  const beach = {
    id: BEACH_ID,
    slug: 'hotel-taybo-beach',
    status: 'active',
    testnetOnly: false,
    parentEnterpriseId: ENTERPRISE_ID,
  };
  const { service } = build({
    enterprises: { [ENTERPRISE_ID]: parent, 'hotel-taybo-beach': beach },
  });
  const filters = [];
  service.repository.listUserCatalog = async (filter) => {
    filters.push(filter);
    return [];
  };
  await assert.rejects(
    service.listPublicCatalogForEnterprise('hotel-taybo-beach'),
    /ENTERPRISE_NOT_FOUND/
  );
  await assert.rejects(
    service.listPublicForEnterprise('hotel-taybo-beach'),
    /ENTERPRISE_NOT_FOUND/
  );

  parent.testnetOnly = false;
  await service.listPublicCatalogForEnterprise('hotel-taybo-beach');
  assert.deepEqual(filters, [{ enterpriseId: BEACH_ID }]);
  parent.status = 'archived';
  await assert.rejects(
    service.listPublicCatalogForEnterprise('hotel-taybo-beach'),
    /ENTERPRISE_NOT_FOUND/
  );
});

test('the presets and references migration keeps one grant per reservation', () => {
  const sql = fs
    .readFileSync(
      path.resolve(
        __dirname,
        '../../../supabase/migrations/20261114_0002_honor_award_presets_references.sql'
      ),
      'utf8'
    )
    .toLowerCase();
  assert.ok(sql.includes('add column art_preset text'));
  assert.ok(sql.includes('add column reference text'));
  assert.ok(sql.includes('honor_award_grants_recipe_reference_uidx'));
});

test('guest emails are validated in linear time and malformed ones refused', async () => {
  const { service } = allyBuild({ users: {} });
  const lookup = (email) =>
    service.guestSummary(principal('partner_operator'), 'req', ENTERPRISE_ID, email);
  for (const bad of ['ada', 'ada@', '@example.com', 'a@b@c.com', 'ada@example', 'a da@x.co']) {
    await assert.rejects(lookup(bad), code('HONOR_AWARD_INPUT_INVALID'));
  }
  // A long input with no structure must be refused fast (it used to backtrack).
  const started = Date.now();
  await assert.rejects(lookup(`a@${'a.'.repeat(5000)}`), code('HONOR_AWARD_INPUT_INVALID'));
  assert.ok(Date.now() - started < 200);
  assert.deepEqual(await lookup('ada@example.com'), { found: false, total: 0, byRecipe: [] });
});

test('Legado first releases Airs reports waiting for a verified email, then lists', async () => {
  const { service, calls } = build({ users: { 'ada@example.test': 'user-1' } });
  const claimed = [];
  await service.listForUser('user-1', async (input) => {
    claimed.push(input);
    assert.equal(calls.listed.length, 0);
  });
  assert.deepEqual(claimed, [{ userId: 'user-1', email: 'ada@example.test' }]);
  assert.deepEqual(calls.listed, [[{ userId: 'user-1' }, false]]);
});

test('Legado skips the claim when the account has no verified email', async () => {
  const { service, calls } = build();
  let claimCalls = 0;
  await service.listForUser('user-2', async () => {
    claimCalls += 1;
  });
  assert.equal(claimCalls, 0);
  assert.deepEqual(calls.listed, [[{ userId: 'user-2' }, false]]);
});

function withStage(t, stage) {
  const previous = process.env.APP_STAGE;
  process.env.APP_STAGE = stage;
  t.after(() => {
    if (previous === undefined) delete process.env.APP_STAGE;
    else process.env.APP_STAGE = previous;
  });
}

test('an ally page lists the medals people can earn with it', async (t) => {
  withStage(t, 'dev');
  const { service } = build({
    enterprises: { 'swing-golf': { id: ENTERPRISE_ID, slug: 'swing-golf', status: 'active' } },
  });
  const filters = [];
  service.repository.listUserCatalog = async (filter) => {
    filters.push(filter);
    return [{ recipe: { id: RECIPE_ID } }];
  };
  const items = await service.listPublicCatalogForEnterprise('swing-golf');
  assert.equal(items.length, 1);
  assert.deepEqual(filters, [{ enterpriseId: ENTERPRISE_ID }]);
  await assert.rejects(service.listPublicCatalogForEnterprise('missing'), /ENTERPRISE_NOT_FOUND/);
});

test('a project page lists its medals; production hides testnet-only and unpublished projects', async (t) => {
  const { service } = build();
  const projects = {
    'fundacion-batis': { id: PROJECT_ID, status: 'published', testnetOnly: false },
    'eco-turismo': { id: 'p2', status: 'published', testnetOnly: true },
    draft: { id: 'p3', status: 'draft', testnetOnly: false },
  };
  service.repository.findProjectBySlug = async (slug) => projects[slug] ?? null;
  const filters = [];
  service.repository.listUserCatalog = async (filter) => {
    filters.push(filter);
    return [];
  };

  withStage(t, 'production');
  await service.listPublicCatalogForProject('fundacion-batis');
  assert.deepEqual(filters, [{ projectId: PROJECT_ID }]);
  await assert.rejects(service.listPublicCatalogForProject('eco-turismo'), /PROJECT_NOT_FOUND/);
  await assert.rejects(service.listPublicCatalogForProject('draft'), /PROJECT_NOT_FOUND/);

  process.env.APP_STAGE = 'dev';
  await service.listPublicCatalogForProject('eco-turismo');
  assert.deepEqual(filters.at(-1), { projectId: 'p2' });
});
