/* eslint-disable */
import assert = require('node:assert/strict');
import { test } from 'node:test';
import { MarketplaceApiError } from '../src/modules/marketplace/marketplace.errors';
import type { MarketplacePublicRepository } from '../src/modules/marketplace/marketplace.repository';
import { MarketplacePublicService } from '../src/modules/marketplace/marketplace.service';
import type {
  EnterpriseRecord,
  ProjectMediaRecord,
  ProjectRecord,
} from '../src/modules/marketplace/marketplace.types';

const enterprise: EnterpriseRecord = {
  id: 'enterprise-1',
  slug: 'forest-hotel',
  displayName: 'Forest Hotel',
  legalName: 'Private legal name',
  status: 'active',
  countryCode: 'CO',
  websiteUrl: 'https://forest.example',
  sortOrder: 0,
  kind: 'company',
  sector: 'Hotelería',
  description: 'Hotel junto al bosque.',
  partnershipStatus: 'in_conversation',
  location: { municipality: 'Santa Marta', department: 'Magdalena' },
  publicContact: { web: 'https://forest.example', phone: 'POR CONFIRMAR' },
  logoUrl: null,
  bannerUrl: null,
  eventDetails: {},
  sites: [],
  internalContacts: [{ name: 'Private contact', email: 'private@forest.example' }],
  pendingItems: ['Private pending item'],
  internalNotes: 'Private internal note',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};
const project: ProjectRecord = {
  id: 'project-1',
  enterpriseId: enterprise.id,
  slug: 'forest-stay',
  status: 'published',
  categoryCode: 'hospitality_ecotourism',
  countryCode: 'CO',
  timeZone: 'America/Bogota',
  defaultLocale: 'es',
  content: {
    es: {
      title: 'Estadía en el bosque',
      location: 'Colombia',
      theme: 'Conservación',
      description: 'Una experiencia regenerativa.',
      waysToContribute: ['Visitar'],
    },
    en: {
      title: 'Forest stay',
      location: 'Colombia',
      theme: 'Conservation',
      description: 'A regenerative experience.',
      waysToContribute: ['Visit'],
    },
  },
  firstPublishedAt: '2026-01-01T00:00:00.000Z',
  publishedAt: '2026-01-01T00:00:00.000Z',
  createdAt: '2025-12-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
  createdBy: { issuer: 'private-issuer', subject: 'private-subject' },
};
const logo: ProjectMediaRecord = {
  id: 'logo-1',
  projectId: project.id,
  kind: 'logo',
  url: 'https://cdn.example/forest-logo.png',
  embedUrl: null,
  altText: { es: 'Logo del hotel', en: 'Hotel logo' },
  caption: {},
  sortOrder: 0,
  isActive: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function repository(
  rows: unknown[],
  affiliations: unknown[] = [],
  products: unknown[] = [],
  enterprises: EnterpriseRecord[] = [],
  medals: unknown[] = []
): MarketplacePublicRepository {
  return {
    listPublished: async () => rows,
    listAffiliations: async () => affiliations,
    listActiveProducts: async () => products,
    findEnterprise: async (by: { slug?: string; id?: string }) =>
      enterprises.find((item) => item.slug === by.slug || item.id === by.id) ?? null,
    listSubBrands: async (parentId: string) =>
      enterprises.filter((item) => item.parentEnterpriseId === parentId),
    listActiveHonorMedals: async (ids: readonly string[]) =>
      (medals as Array<{ partnerEnterpriseId: string }>).filter((item) =>
        ids.includes(item.partnerEnterpriseId)
      ),
  } as unknown as MarketplacePublicRepository;
}

const publicProfile = {
  kind: 'company',
  sector: 'Hotelería',
  description: 'Hotel junto al bosque.',
  partnershipStatus: 'in_conversation',
  location: { municipality: 'Santa Marta', department: 'Magdalena' },
  publicContact: { web: 'https://forest.example', phone: 'POR CONFIRMAR' },
  bannerUrl: null,
  gallery: [],
  eventDetails: {},
  sites: [],
  products: [],
};

function expectNotFound(error: unknown): boolean {
  return (
    error instanceof MarketplaceApiError &&
    error.code === 'ENTERPRISE_NOT_FOUND' &&
    error.getStatus() === 404
  );
}

test('public enterprise list includes only active enterprises with published projects', async () => {
  const service = new MarketplacePublicService(
    repository([
      { project, enterprise, media: [logo] },
      { project: { ...project, id: 'project-2', slug: 'forest-walk' }, enterprise, media: [] },
      {
        project: { ...project, id: 'project-3' },
        enterprise: { ...enterprise, id: 'paused-1', slug: 'paused', status: 'paused' },
        media: [],
      },
      {
        project: { ...project, id: 'draft-1', status: 'draft' },
        enterprise: { ...enterprise, id: 'draft-enterprise', slug: 'draft-enterprise' },
        media: [],
      },
    ])
  );

  const result = await service.listEnterprises('en', undefined, 1, 20);
  assert.equal(result.total, 1);
  assert.deepEqual(result.data[0], {
    id: enterprise.id,
    slug: enterprise.slug,
    displayName: enterprise.displayName,
    // Two owned projects: no single project logo to fall back to.
    logo: null,
    countryCode: 'CO',
    websiteUrl: 'https://forest.example',
    projectCount: 2,
    ...publicProfile,
  });
});

test('public enterprise detail returns localized published projects without internal fields', async () => {
  const service = new MarketplacePublicService(
    repository([
      {
        project,
        enterprise: { ...enterprise, websiteUrl: 'http://unsafe.example' },
        media: [logo],
      },
    ])
  );
  const result = await service.findEnterpriseBySlug(enterprise.slug, 'en');
  assert.equal(result.projects.length, 1);
  assert.equal(result.projects[0].title, 'Forest stay');
  assert.equal(result.websiteUrl, null);
  assert.deepEqual(Object.keys(result).sort(), [
    'bannerUrl',
    'countryCode',
    'description',
    'displayName',
    'eventDetails',
    'gallery',
    'id',
    'kind',
    'location',
    'logo',
    'parentEnterprise',
    'partnershipStatus',
    'products',
    'projectCount',
    'projects',
    'publicContact',
    'sector',
    'sites',
    'slug',
    'subBrands',
    'websiteUrl',
  ]);
  assert.deepEqual(result.subBrands, []);
  assert.equal(result.parentEnterprise, null);
  const serialized = JSON.stringify(result);
  assert.doesNotMatch(serialized, /http:\/\/unsafe/);
  assert.doesNotMatch(
    serialized,
    /Private legal name|private-issuer|private-subject|legalName|createdBy|Private contact|Private pending item|Private internal note|internalContacts|pendingItems|internalNotes/
  );
});

test('paused, archived, and enterprises without published projects are unavailable', async () => {
  for (const status of ['paused', 'archived'] as const) {
    const service = new MarketplacePublicService(
      repository([{ project, enterprise: { ...enterprise, status }, media: [] }])
    );
    await assert.rejects(service.findEnterpriseBySlug(enterprise.slug), expectNotFound);
  }
  const emptyService = new MarketplacePublicService(repository([]));
  await assert.rejects(emptyService.findEnterpriseBySlug(enterprise.slug), expectNotFound);
});

test('affiliated enterprises are listed with their own profile, products and the project they support', async () => {
  const sponsor: EnterpriseRecord = {
    ...enterprise,
    id: 'sponsor-1',
    slug: 'beach-hotels',
    displayName: 'Beach Hotels',
    logoUrl: null,
    sortOrder: 1,
  };
  const products = [
    {
      id: 'product-1',
      enterpriseId: sponsor.id,
      name: 'Noche de hospedaje',
      description: 'Habitación doble',
      airsMin: 5,
      airsMax: null,
      airsNote: 'por noche',
      sortOrder: 0,
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];
  const service = new MarketplacePublicService(
    repository(
      [{ project, enterprise, media: [logo] }],
      [
        { projectId: project.id, enterprise: sponsor },
        {
          projectId: 'unpublished-project',
          enterprise: { ...sponsor, id: 'orphan', slug: 'orphan' },
        },
        {
          projectId: project.id,
          enterprise: { ...sponsor, id: 'paused', slug: 'paused', status: 'paused' },
        },
      ],
      products
    )
  );

  const list = await service.listEnterprises('en');
  assert.deepEqual(
    list.data.map((item) => item.slug),
    ['forest-hotel', 'beach-hotels']
  );

  const detail = await service.findEnterpriseBySlug('beach-hotels', 'en');
  // The project logo belongs to the project; a sponsor without its own logo shows none.
  assert.equal(detail.logo, null);
  assert.equal(detail.projects[0].slug, project.slug);
  assert.equal(detail.projects[0].enterprise.slug, enterprise.slug);
  assert.deepEqual(detail.products, [
    {
      id: 'product-1',
      name: 'Noche de hospedaje',
      description: 'Habitación doble',
      airsMin: 5,
      airsMax: null,
      airsNote: 'por noche',
    },
  ]);
});

test('an enterprise logo set on the enterprise wins over the project logo', async () => {
  const service = new MarketplacePublicService(
    repository([
      {
        project,
        enterprise: { ...enterprise, logoUrl: 'https://cdn.example/own-logo.png' },
        media: [logo],
      },
    ])
  );
  const detail = await service.findEnterpriseBySlug(enterprise.slug, 'en');
  assert.deepEqual(detail.logo, {
    url: 'https://cdn.example/own-logo.png',
    altText: enterprise.displayName,
  });
});

test('an enterprise owning several projects does not borrow one of their logos', async () => {
  const service = new MarketplacePublicService(
    repository([
      { project, enterprise, media: [logo] },
      {
        project: { ...project, id: 'project-2', slug: 'second' },
        enterprise,
        media: [{ ...logo, id: 'logo-2', projectId: 'project-2' }],
      },
    ])
  );
  const detail = await service.findEnterpriseBySlug(enterprise.slug, 'en');
  assert.equal(detail.logo, null);
  assert.equal(detail.projectCount, 2);
});

test('production keeps testnet-only enterprises off the directory; testnet lists them', async (t) => {
  const sponsor = { ...enterprise, id: 'sponsor-1', slug: 'swing-golf' };
  const rows = [{ project, enterprise: { ...enterprise, testnetOnly: true }, media: [logo] }];
  const service = new MarketplacePublicService(
    repository(rows, [{ projectId: project.id, enterprise: sponsor }])
  );
  const previous = process.env.APP_STAGE;
  t.after(() => {
    if (previous === undefined) delete process.env.APP_STAGE;
    else process.env.APP_STAGE = previous;
  });

  process.env.APP_STAGE = 'dev';
  const testnet = await service.listEnterprises('en', undefined, 1, 20);
  assert.deepEqual(
    testnet.data.map((item) => item.slug),
    [enterprise.slug, 'swing-golf']
  );

  process.env.APP_STAGE = 'production';
  const production = await service.listEnterprises('en', undefined, 1, 20);
  assert.deepEqual(
    production.data.map((item) => item.slug),
    ['swing-golf']
  );
  await assert.rejects(service.findEnterpriseBySlug(enterprise.slug, 'en'), expectNotFound);
});

test('a project links its owner only when the owner has a public page', async (t) => {
  const previous = process.env.APP_STAGE;
  t.after(() => {
    if (previous === undefined) delete process.env.APP_STAGE;
    else process.env.APP_STAGE = previous;
  });
  const ownerListed = async (owner: EnterpriseRecord, stage: string): Promise<boolean> => {
    process.env.APP_STAGE = stage;
    const service = new MarketplacePublicService(
      repository([{ project, enterprise: owner, media: [] }])
    );
    const enterprises = await service.listEnterprises('en', undefined, 1, 20);
    const detail = await service.findEnterpriseBySlug(enterprises.data[0].slug, 'en');
    return detail.projects[0].enterprise.listed;
  };

  assert.equal(await ownerListed(enterprise, 'production'), true);
  // Alternun hosts the project; the project page names its foundation, not Alternun.
  assert.equal(await ownerListed({ ...enterprise, slug: 'alternun' }, 'dev'), false);
  assert.equal(await ownerListed({ ...enterprise, testnetOnly: true }, 'dev'), true);

  process.env.APP_STAGE = 'production';
  const hiddenOwner = new MarketplacePublicService(
    repository(
      [{ project, enterprise: { ...enterprise, testnetOnly: true }, media: [] }],
      [
        {
          projectId: project.id,
          enterprise: { ...enterprise, id: 'sponsor-1', slug: 'swing-golf' },
        },
      ]
    )
  );
  const sponsorPage = await hiddenOwner.findEnterpriseBySlug('swing-golf', 'en');
  assert.equal(sponsorPage.projects[0].enterprise.listed, false);
});

const group: EnterpriseRecord = {
  ...enterprise,
  id: 'group-1',
  slug: 'hoteles-taybo',
  displayName: 'Hoteles Taybo',
  logoUrl: 'https://cdn.example/taybo.png',
  sortOrder: 0,
};
function brand(overrides: Partial<EnterpriseRecord>): EnterpriseRecord {
  return {
    ...enterprise,
    parentEnterpriseId: group.id,
    logoUrl: null,
    websiteUrl: null,
    translations: {},
    ...overrides,
  };
}
const beach = brand({
  id: 'beach-1',
  slug: 'hotel-taybo-beach',
  displayName: 'Hotel Taybo Beach',
  sortOrder: 2,
  description: 'Hotel frente al mar.',
  translations: { en: { description: 'Beachfront hotel.' } },
  logoUrl: 'https://cdn.example/beach.png',
  bannerUrl: 'http://cdn.example/unsafe-banner.png',
  websiteUrl: 'https://beach.example',
  location: { municipality: 'Santa Marta' },
  publicContact: { phone: '+57 300 000 0000' },
});
const kai = brand({
  id: 'kai-1',
  slug: 'hotel-taybo-kai',
  displayName: 'Hotel Taybo Kai',
  sortOrder: 1,
});
const roca = brand({ id: 'roca-1', slug: 'villa-roca', displayName: 'Villa Roca', sortOrder: 1 });
function medal(id: string, partnerEnterpriseId: string) {
  return {
    partnerEnterpriseId,
    medal: {
      id,
      kind: 'medal',
      tier: 'gold',
      title: `Medalla ${id}`,
      eventName: null,
      airsAmount: 5,
      badgeImageUrl: null,
      artPreset: 'coast',
    },
  };
}

function withStage(t: { after: (fn: () => void) => void }, stage: string): void {
  const previous = process.env.APP_STAGE;
  process.env.APP_STAGE = stage;
  t.after(() => {
    if (previous === undefined) delete process.env.APP_STAGE;
    else process.env.APP_STAGE = previous;
  });
}

test('the directory lists only main enterprises; sub-brands with projects stay inside', async () => {
  const service = new MarketplacePublicService(
    repository([
      { project, enterprise: group, media: [] },
      {
        project: { ...project, id: 'project-2', slug: 'beach-stay' },
        enterprise: beach,
        media: [],
      },
    ])
  );
  const list = await service.listEnterprises('es');
  assert.deepEqual(
    list.data.map((item) => item.slug),
    ['hoteles-taybo']
  );
  assert.equal(list.total, 1);
});

test('a main enterprise page lists its visible sub-brands with their medals', async (t) => {
  withStage(t, 'production');
  const hidden = [
    brand({ id: 'testnet-1', slug: 'testnet-hotel', testnetOnly: true }),
    brand({ id: 'archived-1', slug: 'archived-hotel', status: 'archived' }),
    brand({ id: 'paused-1', slug: 'paused-hotel', status: 'paused' }),
  ];
  const service = new MarketplacePublicService(
    repository(
      [{ project, enterprise: group, media: [] }],
      [],
      [],
      [group, beach, kai, roca, ...hidden],
      [medal('m1', beach.id), medal('m2', beach.id), medal('m3', roca.id), medal('m4', 'other')]
    )
  );
  const detail = await service.findEnterpriseBySlug('hoteles-taybo', 'en');
  assert.equal(detail.parentEnterprise, null);
  // Sort order first, then name.
  assert.deepEqual(
    detail.subBrands.map((item) => [item.slug, item.medalCount]),
    [
      ['hotel-taybo-kai', 0],
      ['villa-roca', 1],
      ['hotel-taybo-beach', 2],
    ]
  );
  assert.deepEqual(detail.subBrands[2], {
    id: 'beach-1',
    slug: 'hotel-taybo-beach',
    displayName: 'Hotel Taybo Beach',
    description: 'Beachfront hotel.',
    sector: 'Hotelería',
    logoUrl: 'https://cdn.example/beach.png',
    bannerUrl: null,
    location: { municipality: 'Santa Marta' },
    websiteUrl: 'https://beach.example',
    publicContact: { phone: '+57 300 000 0000' },
    medalCount: 2,
    medals: [medal('m1', beach.id).medal, medal('m2', beach.id).medal],
  });
  assert.doesNotMatch(
    JSON.stringify(detail.subBrands),
    /Private|internalContacts|pendingItems|internalNotes|legalName|testnet/
  );
});

test('a sub-brand has its own page, without projects, linked to its parent', async () => {
  const service = new MarketplacePublicService(
    repository([{ project, enterprise: group, media: [] }], [], [], [group, beach, kai])
  );
  const detail = await service.findEnterpriseBySlug('hotel-taybo-beach', 'es');
  assert.equal(detail.slug, 'hotel-taybo-beach');
  assert.equal(detail.description, 'Hotel frente al mar.');
  assert.equal(detail.projectCount, 0);
  assert.deepEqual(detail.projects, []);
  assert.deepEqual(detail.subBrands, []);
  assert.deepEqual(detail.parentEnterprise, {
    slug: 'hoteles-taybo',
    displayName: 'Hoteles Taybo',
    logoUrl: 'https://cdn.example/taybo.png',
  });
});

test('a sub-brand is hidden when it or its parent is hidden', async (t) => {
  const page = (enterprises: EnterpriseRecord[]) =>
    new MarketplacePublicService(repository([], [], [], enterprises)).findEnterpriseBySlug(
      'hotel-taybo-beach'
    );

  withStage(t, 'production');
  await assert.rejects(page([{ ...group, testnetOnly: true }, beach]), expectNotFound);
  await assert.rejects(page([group, { ...beach, testnetOnly: true }]), expectNotFound);
  await assert.rejects(page([{ ...group, status: 'archived' }, beach]), expectNotFound);
  await assert.rejects(page([group, { ...beach, status: 'archived' }]), expectNotFound);
  await assert.rejects(page([beach]), expectNotFound);
  assert.equal((await page([group, beach])).slug, 'hotel-taybo-beach');

  process.env.APP_STAGE = 'dev';
  assert.equal((await page([{ ...group, testnetOnly: true }, beach])).slug, 'hotel-taybo-beach');
});

test('a main enterprise without projects has a page only while it has visible sub-brands', async () => {
  const page = (enterprises: EnterpriseRecord[]) =>
    new MarketplacePublicService(repository([], [], [], enterprises)).findEnterpriseBySlug(
      'hoteles-taybo',
      'es'
    );
  const detail = await page([group, beach]);
  assert.equal(detail.projectCount, 0);
  assert.deepEqual(
    detail.subBrands.map((item) => item.slug),
    ['hotel-taybo-beach']
  );
  await assert.rejects(page([group]), expectNotFound);
  await assert.rejects(page([group, { ...beach, status: 'paused' }]), expectNotFound);
});
