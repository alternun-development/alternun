const assert = require('node:assert/strict');
const test = require('node:test');

const { MarketplaceApiError } = require('../src/modules/marketplace/marketplace.errors.ts');
const { HonorAwardService } = require('../src/modules/marketplace/honor-award.service.ts');
const {
  claimCodeHint,
  generateClaimCode,
  hashClaimCode,
  normalizeClaimCode,
} = require('../src/modules/marketplace/honor-award-codes.ts');

const ENTERPRISE_ID = '5f51a565-179d-49f9-aba3-a256c1373807';
const PROJECT_ID = '82225501-a047-4494-a33e-bd54f3583dc8';
const code = (expected) => (error) =>
  error instanceof MarketplaceApiError && error.code === expected;

const TORNEO = {
  id: '6a061a6a-b9d0-4934-96b1-5102617bdc76',
  kind: 'medal',
  tier: 'generic',
  audience: 'user',
  title: 'Manglar Verde',
  eventName: 'Tour Callaway Colombia',
  airsAmount: 5,
  isActive: true,
  projectId: PROJECT_ID,
  partnerEnterpriseId: ENTERPRISE_ID,
};

function operator(overrides = {}) {
  return {
    iss: 'issuer',
    aud: 'app',
    sub: 'operator-subject',
    roles: ['partner_operator'],
    organizationIds: [],
    email: 'ops@swinggolf.example',
    emailVerified: true,
    ...overrides,
  };
}

/** A hotel medal: 1 Airs per night, set only on the award. */
const GAIRA = {
  ...TORNEO,
  id: '0d4e2f6a-7b8c-4d9e-8f01-23456789abcd',
  title: 'Viajero del Gaira',
  eventName: 'Hotel Taybo Beach',
  airsAmount: 1,
};

const STAY = {
  id: 'b0c9b8f5-6f63-4bb5-9a49-3f4b1e1c2d01',
  enterpriseId: ENTERPRISE_ID,
  name: 'Estadía Hotel Taybo Beach',
  recipeId: GAIRA.id,
};

function build({
  recipes = [TORNEO, GAIRA],
  products = [STAY],
  subBrands = {},
  users = {},
  medal = { id: 'medal-1', name: 'Manglar Verde', imageUrl: 'https://cdn.example/m.png' },
  holds = false,
  openReport = false,
  usedReferences = [],
  clientRecordFails = false,
  redeem = {
    ok: true,
    recipeId: TORNEO.id,
    airsAmount: 5,
    reportId: 'report-1',
    reportStatus: 'released',
    grantId: 'grant-1',
  },
} = {}) {
  const calls = {
    audits: [],
    submits: [],
    codes: [],
    redeems: [],
    notified: [],
    grants: [],
    clients: [],
  };
  const repository = {
    findRecipe: async (id) => recipes.find((item) => item.id === id) ?? null,
    updateRecipe: async (id, input) => {
      const recipe = recipes.find((item) => item.id === id);
      if (recipe) Object.assign(recipe, input);
      return recipe ?? null;
    },
    // As the database join does: a product's Airs per night are its award's.
    listDeskProducts: async (ids) =>
      products
        .filter((item) => ids.includes(item.enterpriseId))
        .map((item) => ({
          ...item,
          airsPerUnit: recipes.find((recipe) => recipe.id === item.recipeId)?.airsAmount ?? 0,
        })),
    listUserCatalog: async ({ enterpriseIds }) =>
      recipes
        .filter((item) => enterpriseIds.includes(item.partnerEnterpriseId))
        .map((recipe) => ({ recipe, project: null, partner: null })),
    listSubBrandIds: async (enterpriseId) => subBrands[enterpriseId] ?? [],
    findUserIdByEmail: async (email) => users[email] ?? null,
    findHonorMedal: async () => medal,
    recordEnterpriseClient: async (input) => {
      if (clientRecordFails) throw new Error('storage down');
      calls.clients.push(input);
    },
    holdsRecipe: async () => holds,
    hasOpenMedalReport: async () => openReport,
    medalReferenceUsed: async (medalId, reference) =>
      usedReferences.includes(`${medalId}:${reference}`),
    insertGrant: async (grant) => {
      calls.grants.push(grant);
      return { id: 'grant-x', ...grant };
    },
    insertClaimCode: async (row) => {
      calls.codes.push(row);
      return {
        id: 'code-1',
        recipeId: row.recipeId,
        hint: row.hint,
        maxRedemptions: row.maxRedemptions,
      };
    },
    revokeClaimCode: async (id) => (id === 'code-1' ? { id, revokedAt: 'now' } : null),
    listClaimCodes: async () => [],
    redeemClaimCode: async (...args) => {
      calls.redeems.push(args);
      return redeem;
    },
  };
  const adminRepository = { audit: async (entry) => calls.audits.push(entry) };
  const airsReports = {
    submit: async (principal, requestId, projectId, input) => {
      calls.submits.push({ principal, projectId, input });
      return { report: { id: 'report-1', status: 'released' }, idempotent: false };
    },
    notifyReport: async (id) => calls.notified.push(id),
  };
  return {
    service: new HonorAwardService(repository, adminRepository, airsReports),
    calls,
  };
}

test('codes are 60 random bits shown as XXXX-XXXX-XXXX in Crockford base32', () => {
  const seen = new Set();
  for (let i = 0; i < 200; i += 1) {
    const value = generateClaimCode();
    assert.match(value, /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    seen.add(value);
  }
  assert.equal(seen.size, 200);
});

test('typed codes are normalized before hashing; anything else is refused', () => {
  assert.equal(normalizeClaimCode(' 7k2m-qx9d-4hvt '), '7K2MQX9D4HVT');
  // People confuse O with 0 and I or L with 1.
  assert.equal(normalizeClaimCode('OIL0-1111-2222'), '011011112222');
  assert.equal(normalizeClaimCode('7K2M QX9D 4HVT'), '7K2MQX9D4HVT');
  assert.equal(normalizeClaimCode('7K2M-QX9D-4HV'), null);
  assert.equal(normalizeClaimCode('7K2M-QX9D-4HVU'), null); // U is not in the alphabet
  assert.equal(normalizeClaimCode('x'.repeat(65)), null);
  assert.equal(hashClaimCode('7K2MQX9D4HVT'), hashClaimCode(normalizeClaimCode('7k2m-qx9d-4hvt')));
  assert.match(hashClaimCode('7K2MQX9D4HVT'), /^[0-9a-f]{64}$/);
  assert.equal(claimCodeHint('7K2MQX9D4HVT'), '4HVT');
});

test('sending an award with Airs files an Airs report with its medal and amount', async () => {
  const { service, calls } = build({ users: { 'ada@example.com': 'user-1' } });
  const result = await service.grantFromEnterprise(operator(), 'req', ENTERPRISE_ID, {
    recipeId: TORNEO.id,
    email: ' Ada@Example.com ',
  });
  assert.deepEqual(result, {
    kind: 'airs_report',
    reportId: 'report-1',
    reportStatus: 'released',
    airsAmount: 5,
  });
  const [submit] = calls.submits;
  assert.equal(submit.projectId, PROJECT_ID);
  assert.equal(submit.input.recipientEmail, 'ada@example.com');
  assert.equal(submit.input.amount, 5);
  assert.equal(submit.input.medalId, 'medal-1');
  assert.equal(submit.input.concept, 'Galardón Manglar Verde · Tour Callaway Colombia');
  assert.equal(submit.input.documentNumber, 'GALARDON-6A061A6A');
  assert.equal(calls.grants.length, 0);
  assert.equal(calls.audits.at(-1).action, 'honor_award.sent');
});

test('people without an account can be sent the award with their name', async () => {
  const { service, calls } = build();
  await service.grantFromEnterprise(operator(), 'req', ENTERPRISE_ID, {
    recipeId: TORNEO.id,
    email: 'new@example.com',
    recipientName: ' Ana Pérez ',
    reference: 'FAC-77',
  });
  assert.equal(calls.submits[0].input.recipientName, 'Ana Pérez');
  assert.equal(calls.submits[0].input.documentNumber, 'FAC-77');
});

test('a stay of several nights gives the Airs per night and the medal once', async () => {
  const { service, calls } = build();
  const result = await service.grantFromEnterprise(operator(), 'req', ENTERPRISE_ID, {
    recipeId: TORNEO.id,
    email: 'guest@example.com',
    recipientName: 'Ana',
    reference: 'RES-300',
    nights: 3,
  });
  assert.equal(calls.submits.length, 1);
  assert.equal(calls.submits[0].input.amount, TORNEO.airsAmount * 3);
  assert.equal(calls.submits[0].input.medalId, 'medal-1');
  assert.match(calls.submits[0].input.concept, / · 3 noches$/);
  assert.equal(result.airsAmount, TORNEO.airsAmount * 3);

  for (const nights of [0, 31, 1.5]) {
    await assert.rejects(
      service.grantFromEnterprise(operator(), 'req', ENTERPRISE_ID, {
        recipeId: TORNEO.id,
        email: 'guest@example.com',
        reference: `RES-${nights}`,
        nights,
      }),
      code('HONOR_AWARD_INPUT_INVALID')
    );
  }
  assert.equal(calls.submits.length, 1);
});

test("a desk product gives its award and the award's Airs per night", async () => {
  const { service, calls } = build();
  const result = await service.grantFromEnterprise(operator(), 'req', ENTERPRISE_ID, {
    productId: STAY.id,
    email: 'guest@example.com',
    recipientName: 'Ana',
    reference: 'RES-400',
    nights: 3,
  });
  assert.equal(calls.submits[0].input.amount, 3);
  assert.equal(calls.submits[0].input.medalId, 'medal-1');
  assert.equal(result.airsAmount, 3);

  // The product decides the Airs and the award: none can be typed or swapped in.
  for (const extra of [{ airsAmount: 50 }, { recipeId: '9e0a4c3e-1111-4222-8333-444455556666' }]) {
    await assert.rejects(
      service.grantFromEnterprise(operator(), 'req', ENTERPRISE_ID, {
        productId: STAY.id,
        email: 'guest@example.com',
        reference: 'RES-401',
        ...extra,
      }),
      code('HONOR_AWARD_INPUT_INVALID')
    );
  }
  await assert.rejects(
    service.grantFromEnterprise(operator(), 'req', ENTERPRISE_ID, {
      productId: '5d1f0c7a-0000-4000-8000-000000000000',
      email: 'guest@example.com',
    }),
    code('HONOR_AWARD_NOT_FOUND')
  );
  assert.equal(calls.submits.length, 1);
});

test("changing the award's Airs changes what every product linked to it gives", async () => {
  const { service, calls } = build({ recipes: [TORNEO, { ...GAIRA, airsAmount: 2 }] });
  const desk = await service.deskForEnterprise(operator(), 'req', ENTERPRISE_ID);
  assert.equal(desk.products[0].airsPerUnit, 2);
  await service.grantFromEnterprise(operator(), 'req', ENTERPRISE_ID, {
    productId: STAY.id,
    email: 'guest@example.com',
    reference: 'RES-402',
    nights: 3,
  });
  assert.equal(calls.submits[0].input.amount, 6);
});

test('project moderators give awards with their own Airs, never typed Airs nor codes', async () => {
  const { service, calls } = build();
  const moderator = operator({ roles: ['project_moderator'] });
  const desk = await service.deskForEnterprise(moderator, 'req', ENTERPRISE_ID);
  assert.deepEqual(
    desk.products.map((item) => item.id),
    [STAY.id]
  );
  assert.equal(desk.manualAirs, false);
  // The desk shows the card the person will get: the awards of the ally come with it.
  assert.ok(desk.awards.some((item) => item.recipe.id === STAY.recipeId));
  await service.grantFromEnterprise(moderator, 'req', ENTERPRISE_ID, {
    productId: STAY.id,
    email: 'guest@example.com',
    reference: 'RES-500',
    nights: 2,
  });
  assert.equal(calls.submits[0].input.amount, 2);
  // Without a product (an ally with none yet) the award gives its own Airs per night.
  await service.grantFromEnterprise(moderator, 'req', ENTERPRISE_ID, {
    recipeId: GAIRA.id,
    email: 'guest@example.com',
    reference: 'RES-501',
    nights: 3,
  });
  assert.equal(calls.submits[1].input.amount, 3);

  await assert.rejects(
    service.grantFromEnterprise(moderator, 'req', ENTERPRISE_ID, {
      recipeId: TORNEO.id,
      email: 'guest@example.com',
      airsAmount: 10,
    }),
    code('PERMISSION_DENIED')
  );
  await assert.rejects(
    service.createClaimCode(moderator, 'req', ENTERPRISE_ID, {
      recipeId: TORNEO.id,
      maxRedemptions: 5,
      validDays: 7,
    }),
    code('PERMISSION_DENIED')
  );
  assert.equal(calls.submits.length, 2);

  const readonly = operator({ roles: ['partner_readonly'] });
  await assert.rejects(
    service.deskForEnterprise(readonly, 'req', ENTERPRISE_ID),
    code('PERMISSION_DENIED')
  );
});

test("only Alternun's admins change an award's Airs per night; the rest only see it", async () => {
  const gaira = { ...GAIRA };
  const { service, calls } = build({ recipes: [TORNEO, gaira] });
  const owner = operator({ roles: ['platform_owner'] });
  assert.equal((await service.deskForEnterprise(owner, 'req', ENTERPRISE_ID)).canEditAirs, true);
  assert.equal(
    (await service.deskForEnterprise(operator(), 'req', ENTERPRISE_ID)).canEditAirs,
    false
  );
  const updated = await service.updateDeskRecipeAirs(owner, 'req', ENTERPRISE_ID, gaira.id, 2);
  assert.equal(updated.airsAmount, 2);
  const audit = calls.audits.find((entry) => entry.action === 'honor_award_recipe.updated');
  assert.deepEqual([audit.beforeState, audit.afterState], [{ airsAmount: 1 }, { airsAmount: 2 }]);
  // The products linked to it follow: a night now gives 2.
  assert.equal(
    (await service.deskForEnterprise(owner, 'req', ENTERPRISE_ID)).products[0].airsPerUnit,
    2
  );

  for (const roles of [['partner_operator'], ['sub_admin'], ['project_moderator']]) {
    await assert.rejects(
      service.updateDeskRecipeAirs(operator({ roles }), 'req', ENTERPRISE_ID, gaira.id, 9),
      code('PERMISSION_DENIED')
    );
  }
  for (const amount of [-1, 1.5, 1_000_001]) {
    await assert.rejects(
      service.updateDeskRecipeAirs(owner, 'req', ENTERPRISE_ID, gaira.id, amount),
      code('HONOR_AWARD_INPUT_INVALID')
    );
  }
  await assert.rejects(
    service.updateDeskRecipeAirs(
      owner,
      'req',
      ENTERPRISE_ID,
      '9e0a4c3e-1111-4222-8333-444455556666',
      3
    ),
    code('HONOR_AWARD_NOT_FOUND')
  );
  assert.equal(gaira.airsAmount, 2);
});

test('admins send only the Airs, without the award, to someone who already holds it', async () => {
  const { service, calls } = build({ holds: true });
  const subAdmin = operator({ roles: ['sub_admin'] });
  const result = await service.grantFromEnterprise(subAdmin, 'req', ENTERPRISE_ID, {
    recipeId: GAIRA.id,
    withoutAward: true,
    email: 'guest@example.com',
    nights: 3,
  });
  // No medal and no "already holds it" check: the award only says the mission and its Airs.
  assert.equal(calls.submits[0].input.medalId, undefined);
  assert.equal(calls.submits[0].input.amount, 3);
  assert.equal(calls.submits[0].projectId, PROJECT_ID);
  assert.match(calls.submits[0].input.concept, /^Airs Viajero del Gaira/);
  assert.equal(result.airsAmount, 3);
  assert.ok(calls.audits.some((entry) => entry.action === 'honor_award.airs_sent'));
  await service.grantFromEnterprise(subAdmin, 'req', ENTERPRISE_ID, {
    recipeId: GAIRA.id,
    withoutAward: true,
    airsAmount: 7,
    email: 'guest@example.com',
  });
  assert.equal(calls.submits[1].input.amount, 7);

  // A product always gives its award; zero Airs would send nothing.
  for (const extra of [{ productId: STAY.id }, { recipeId: GAIRA.id, airsAmount: 0 }]) {
    await assert.rejects(
      service.grantFromEnterprise(subAdmin, 'req', ENTERPRISE_ID, {
        recipeId: GAIRA.id,
        withoutAward: true,
        email: 'guest@example.com',
        ...extra,
      }),
      code('HONOR_AWARD_INPUT_INVALID')
    );
  }
  await assert.rejects(
    service.grantFromEnterprise(operator({ roles: ['project_moderator'] }), 'req', ENTERPRISE_ID, {
      recipeId: GAIRA.id,
      withoutAward: true,
      email: 'guest@example.com',
    }),
    code('PERMISSION_DENIED')
  );
  assert.equal(calls.submits.length, 2);
});

test('without a product, admins type the Airs of the award', async () => {
  const { service, calls } = build();
  const subAdmin = operator({ roles: ['sub_admin'] });
  assert.equal((await service.deskForEnterprise(subAdmin, 'req', ENTERPRISE_ID)).manualAirs, true);
  const result = await service.grantFromEnterprise(subAdmin, 'req', ENTERPRISE_ID, {
    recipeId: TORNEO.id,
    email: 'guest@example.com',
    reference: 'RES-600',
    airsAmount: 12,
  });
  assert.equal(calls.submits[0].input.amount, 12);
  assert.equal(result.airsAmount, 12);
  for (const airsAmount of [-1, 2.5, 1_000_001]) {
    await assert.rejects(
      service.grantFromEnterprise(subAdmin, 'req', ENTERPRISE_ID, {
        recipeId: TORNEO.id,
        email: 'guest@example.com',
        reference: `RES-${airsAmount}`,
        airsAmount,
      }),
      code('HONOR_AWARD_INPUT_INVALID')
    );
  }
  await assert.rejects(
    service.grantFromEnterprise(subAdmin, 'req', ENTERPRISE_ID, { email: 'guest@example.com' }),
    code('HONOR_AWARD_INPUT_INVALID')
  );
});

test('a reference (reservation) gives an award with Airs only once', async () => {
  const { service, calls } = build({
    users: { 'ada@example.com': 'user-1' },
    holds: true,
    usedReferences: ['medal-1:RES-100'],
  });
  await assert.rejects(
    service.grantFromEnterprise(operator(), 'req', ENTERPRISE_ID, {
      recipeId: TORNEO.id,
      email: 'other@example.com',
      reference: ' RES-100 ',
    }),
    code('HONOR_AWARD_ALREADY_GRANTED')
  );
  assert.equal(calls.submits.length, 0);
  // A new stay of someone who already holds the medal is still given.
  await service.grantFromEnterprise(operator(), 'req', ENTERPRISE_ID, {
    recipeId: TORNEO.id,
    email: 'ada@example.com',
    reference: 'RES-101',
  });
  assert.equal(calls.submits[0].input.documentNumber, 'RES-101');
});

test('an award with Airs is not sent twice without a reference, nor without its medal', async () => {
  const held = build({ users: { 'ada@example.com': 'user-1' }, holds: true });
  await assert.rejects(
    held.service.grantFromEnterprise(operator(), 'req', ENTERPRISE_ID, {
      recipeId: TORNEO.id,
      email: 'ada@example.com',
    }),
    code('HONOR_AWARD_ALREADY_GRANTED')
  );
  const waiting = build({ openReport: true });
  await assert.rejects(
    waiting.service.grantFromEnterprise(operator(), 'req', ENTERPRISE_ID, {
      recipeId: TORNEO.id,
      email: 'new@example.com',
      recipientName: 'Ana',
    }),
    code('HONOR_AWARD_ALREADY_GRANTED')
  );
  const unlinked = build({ medal: null });
  await assert.rejects(
    unlinked.service.grantFromEnterprise(operator(), 'req', ENTERPRISE_ID, {
      recipeId: TORNEO.id,
      email: 'ada@example.com',
    }),
    code('HONOR_AWARD_AIRS_NOT_CONFIGURED')
  );
  assert.equal(held.calls.submits.length + waiting.calls.submits.length, 0);
});

test('a claim code is shown once and only its hash is stored, with its creator', async () => {
  const { service, calls } = build();
  const before = Date.now();
  const created = await service.createClaimCode(operator(), 'req', ENTERPRISE_ID, {
    recipeId: TORNEO.id,
    label: ' Torneo 21 y 22 ',
    maxRedemptions: 120,
    validDays: 3,
  });
  const [row] = calls.codes;
  assert.match(created.code, /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
  assert.equal(row.codeHash, hashClaimCode(normalizeClaimCode(created.code)));
  assert.equal(JSON.stringify(row).includes(created.code.replace(/-/g, '')), false);
  assert.equal(row.hint, created.code.slice(-4));
  assert.equal(row.label, 'Torneo 21 y 22');
  assert.equal(row.maxRedemptions, 120);
  const expires = Date.parse(row.expiresAt) - before;
  assert.ok(expires >= 3 * 86_400_000 && expires < 3 * 86_400_000 + 60_000);
  assert.deepEqual(row.creator, {
    issuer: 'issuer',
    subject: 'operator-subject',
    roles: ['partner_operator'],
    email: 'ops@swinggolf.example',
  });
  assert.equal(calls.audits.at(-1).action, 'honor_award.code_created');
  assert.equal(JSON.stringify(calls.audits).includes(created.code), false);
});

test('claim codes need a granting role, a verified creator email and sane limits', async () => {
  const { service } = build();
  const input = { recipeId: TORNEO.id, maxRedemptions: 10, validDays: 7 };
  await assert.rejects(
    service.createClaimCode(operator({ roles: ['project_moderator'] }), 'r', ENTERPRISE_ID, input),
    code('PERMISSION_DENIED')
  );
  await assert.rejects(
    service.createClaimCode(operator({ emailVerified: false }), 'r', ENTERPRISE_ID, input),
    code('HONOR_CODE_CREATOR_EMAIL_REQUIRED')
  );
  for (const bad of [
    { maxRedemptions: 0 },
    { maxRedemptions: 10_001 },
    { validDays: 0 },
    { validDays: 366 },
    { validDays: 1.5 },
  ]) {
    await assert.rejects(
      service.createClaimCode(operator(), 'r', ENTERPRISE_ID, { ...input, ...bad }),
      code('HONOR_AWARD_INPUT_INVALID')
    );
  }
  await assert.rejects(
    service.createClaimCode(operator(), 'r', 'another-enterprise', input),
    code('HONOR_AWARD_NOT_FOUND')
  );
  await assert.rejects(
    service.revokeClaimCode(operator(), 'r', ENTERPRISE_ID, 'missing'),
    code('HONOR_CODE_NOT_FOUND')
  );
});

test('the desk makes the person a client of the hotel behind the medal, even from the group', async () => {
  const HOTEL_ID = '0b6f2a4e-5d0c-4a59-9a0e-2f7f1e0c9b11';
  const stay = { ...TORNEO, id: 'stay-1', partnerEnterpriseId: HOTEL_ID };
  const { service, calls } = build({
    recipes: [stay],
    subBrands: { [ENTERPRISE_ID]: [HOTEL_ID] },
    users: { 'ada@example.com': 'user-1' },
  });
  await service.grantFromEnterprise(operator(), 'req', ENTERPRISE_ID, {
    recipeId: 'stay-1',
    email: ' Ada@Example.com ',
    recipientName: 'Ada',
    reference: 'RES-7',
  });
  assert.deepEqual(calls.clients, [
    {
      enterpriseId: HOTEL_ID,
      email: 'ada@example.com',
      userId: 'user-1',
      name: 'Ada',
      source: 'desk',
      projectId: PROJECT_ID,
    },
  ]);
});

test('a client that cannot be recorded never undoes the medal', async () => {
  const { service, calls } = build({ clientRecordFails: true });
  const result = await service.grantFromEnterprise(operator(), 'req', ENTERPRISE_ID, {
    recipeId: TORNEO.id,
    email: 'ada@example.com',
  });
  assert.equal(result.kind, 'airs_report');
  assert.equal(calls.submits.length, 1);
  assert.equal(calls.clients.length, 0);
});

test('a main enterprise creates claim codes for the honor awards of its sub-brands', async () => {
  const HOTEL_ID = '0b6f2a4e-5d0c-4a59-9a0e-2f7f1e0c9b11';
  const stay = { ...TORNEO, id: 'stay-1', airsAmount: 0, partnerEnterpriseId: HOTEL_ID };
  const { service, calls } = build({
    recipes: [stay],
    subBrands: { [ENTERPRISE_ID]: [HOTEL_ID] },
  });
  const input = { recipeId: 'stay-1', maxRedemptions: 5, validDays: 7 };
  await service.createClaimCode(operator(), 'req', ENTERPRISE_ID, input);
  // The code belongs to the main enterprise, whose team created it.
  assert.equal(calls.codes[0].enterpriseId, ENTERPRISE_ID);
  assert.equal(calls.codes[0].recipeId, 'stay-1');
  await assert.rejects(
    service.createClaimCode(operator(), 'req', 'another-enterprise', input),
    code('HONOR_AWARD_NOT_FOUND')
  );
});

test('redeeming sends the hash, emails the report and returns the award to claim', async () => {
  const { service, calls } = build();
  const result = await service.redeemClaimCode('user-1', '7k2m qx9d 4hvt', 'req-9');
  assert.deepEqual(calls.redeems[0], ['user-1', hashClaimCode('7K2MQX9D4HVT'), 'req-9']);
  assert.deepEqual(calls.notified, ['report-1']);
  assert.deepEqual(result, {
    recipeId: TORNEO.id,
    airsAmount: 5,
    reportStatus: 'released',
    grantId: 'grant-1',
  });
});

test('a malformed code never reaches the database; refusals keep their reason', async () => {
  const { service, calls } = build({ redeem: { ok: false, reasonCode: 'HONOR_CODE_EXPIRED' } });
  await assert.rejects(service.redeemClaimCode('user-1', 'nope', 'r'), code('HONOR_CODE_INVALID'));
  assert.equal(calls.redeems.length, 0);
  await assert.rejects(
    service.redeemClaimCode('user-1', '7K2M-QX9D-4HVT', 'r'),
    code('HONOR_CODE_EXPIRED')
  );
  assert.deepEqual(calls.notified, []);
});
