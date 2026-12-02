/* eslint-disable */
import 'reflect-metadata';
import assert = require('node:assert/strict');
import { test } from 'node:test';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { AdminPrincipal } from '../src/common/admin-auth/admin-auth.guard';
import {
  CreateProjectMediaDto,
  UpdateEnterpriseDto,
  UpdateProjectMediaDto,
} from '../src/modules/marketplace/marketplace.dto';
import {
  MarketplaceAdminRepository,
  type MarketplacePublicRepository,
} from '../src/modules/marketplace/marketplace.repository';
import {
  MarketplaceAdminService,
  MarketplacePublicService,
} from '../src/modules/marketplace/marketplace.service';
import type {
  EnterpriseRecord,
  ProjectMediaRecord,
  ProjectRecord,
} from '../src/modules/marketplace/marketplace.types';

const HASH = 'LEHV6nWB2yk8pyo0adR*.7kCMdnj';
const OTHER_HASH = 'LKO2?U%2Tw=w]~RBVZRi};RPxuwH';

const enterprise = {
  id: 'e1',
  slug: 'swing-golf-colombia',
  displayName: 'Swing Golf Colombia',
  status: 'active',
  sortOrder: 0,
  logoUrl: 'https://cdn.example/logo.png',
  bannerUrl: 'https://cdn.example/banner.jpg',
  logoBlurhash: HASH,
  bannerBlurhash: OTHER_HASH,
} as EnterpriseRecord;

const project = {
  id: 'p1',
  enterpriseId: enterprise.id,
  slug: 'torneo-swing-golf',
  status: 'published',
  defaultLocale: 'es',
  content: {
    es: {
      title: 'Torneo',
      location: 'Bogotá',
      theme: 'Golf',
      description: 'Torneo de golf.',
      waysToContribute: ['Jugar'],
    },
  },
} as unknown as ProjectRecord;

function media(overrides: Partial<ProjectMediaRecord> = {}): ProjectMediaRecord {
  return {
    id: 'm1',
    projectId: 'p1',
    kind: 'cover',
    url: 'https://cdn.example/cover.jpg',
    embedUrl: null,
    altText: { es: 'Portada' },
    caption: {},
    sortOrder: 0,
    isActive: true,
    blurhash: HASH,
    createdAt: 'now',
    updatedAt: 'now',
    ...overrides,
  };
}

function principal(...roles: string[]): AdminPrincipal {
  return { iss: 'issuer', aud: 'admin', sub: 'subject', roles, organizationIds: [] };
}

function publicService(listed: EnterpriseRecord, items: ProjectMediaRecord[] = []) {
  return new MarketplacePublicService({
    listPublished: async () => [{ project, enterprise: listed, media: items }],
    listAffiliations: async () => [],
    listActiveProducts: async () => [],
    listSubBrands: async () => [],
    listActiveHonorMedals: async () => [],
  } as unknown as MarketplacePublicRepository);
}

function adminService(existing: ProjectMediaRecord = media()) {
  const calls: Record<string, unknown[][]> = {};
  const record =
    (name: string, result?: unknown) =>
    async (...args: unknown[]) => {
      (calls[name] ??= []).push(args);
      return result;
    };
  const service = new MarketplaceAdminService({
    audit: async () => undefined,
    actorHasScope: async () => true,
    findEnterprise: async () => enterprise,
    findProject: async () => project,
    findMedia: async () => existing,
    updateEnterprise: record('updateEnterprise', enterprise),
    createMedia: record('createMedia', existing),
    updateMedia: record('updateMedia', existing),
    allowedHosts: async () => ['cdn.example'],
  } as any);
  return { service, calls };
}

const errors = (dto: new () => object, body: object) =>
  validateSync(plainToInstance(dto, body) as object, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });

test('the DTOs accept a base83 blurhash of 6 to 100 characters', () => {
  const image = { kind: 'cover', url: 'https://cdn.example/a.jpg' };
  assert.deepEqual(errors(CreateProjectMediaDto, { ...image, blurhash: HASH }), []);
  assert.deepEqual(errors(CreateProjectMediaDto, image), []);
  assert.deepEqual(errors(UpdateProjectMediaDto, { blurhash: OTHER_HASH }), []);
  assert.deepEqual(
    errors(UpdateEnterpriseDto, {
      logoBlurhash: HASH,
      bannerBlurhash: '',
      gallery: [{ url: 'https://cdn.example/a.jpg', altText: 'Campo', blurhash: OTHER_HASH }],
    }),
    []
  );
  for (const blurhash of ['L00', 'x'.repeat(101), 'LEHV6nWB 2yk8', 'LEHV6n<script>', 42]) {
    assert.notDeepEqual(errors(CreateProjectMediaDto, { ...image, blurhash }), [], `${blurhash}`);
    assert.notDeepEqual(errors(UpdateEnterpriseDto, { logoBlurhash: blurhash }), []);
    assert.notDeepEqual(
      errors(UpdateEnterpriseDto, {
        gallery: [{ url: 'https://cdn.example/a.jpg', altText: '', blurhash }],
      }),
      []
    );
  }
  // Only the logo and banner fields take an empty string (to clear them).
  assert.notDeepEqual(errors(CreateProjectMediaDto, { ...image, blurhash: '' }), []);
});

test('the repository reads and writes media blurhash', async () => {
  const inserts: unknown[] = [];
  const updates: unknown[] = [];
  let row: Record<string, unknown> = { id: 'm1', kind: 'cover', blurhash: HASH };
  const query = {
    insert(values: unknown) {
      inserts.push(values);
      return query;
    },
    update(values: unknown) {
      updates.push(values);
      return query;
    },
    eq: () => query,
    select: () => query,
    single: async () => ({ data: row, error: null }),
    maybeSingle: async () => ({ data: row, error: null }),
  };
  const repository = new MarketplaceAdminRepository({ from: () => query } as never);
  const actor = { issuer: 'issuer', subject: 'subject', roles: ['platform_owner'] };

  const created = await repository.createMedia(
    'p1',
    { kind: 'cover', url: 'https://cdn.example/a.jpg', blurhash: HASH },
    actor
  );
  assert.equal((inserts[0] as Record<string, unknown>).blurhash, HASH);
  assert.equal(created.blurhash, HASH);
  // Without a blurhash the insert leaves the column to its default (null).
  await repository.createMedia('p1', { kind: 'cover', url: 'https://cdn.example/b.jpg' }, actor);
  assert.equal('blurhash' in (inserts[1] as Record<string, unknown>), false);

  await repository.updateMedia('p1', 'm1', { blurhash: null }, actor);
  assert.deepEqual(updates[0], {
    blurhash: null,
    updated_by_issuer: 'issuer',
    updated_by_subject: 'subject',
  });
  row = { id: 'm1', kind: 'cover' };
  assert.equal((await repository.updateMedia('p1', 'm1', {}, actor)).blurhash, null);
});

test('the repository reads and writes enterprise logo, banner and gallery blurhash', async () => {
  const writes: unknown[] = [];
  const row = {
    id: 'e1',
    logo_blurhash: HASH,
    banner_blurhash: null,
    gallery: [
      { url: 'https://cdn.example/a.jpg', altText: 'Campo', blurhash: OTHER_HASH },
      { url: 'https://cdn.example/b.jpg', altText: '', blurhash: 7 },
    ],
  };
  const query = {
    update(values: unknown) {
      writes.push(values);
      return query;
    },
    eq: () => query,
    select: () => query,
    maybeSingle: async () => ({ data: row, error: null }),
  };
  const repository = new MarketplaceAdminRepository({ from: () => query } as never);
  const saved = await repository.updateEnterprise(
    'e1',
    { logoBlurhash: HASH, bannerBlurhash: null },
    { issuer: 'issuer', subject: 'subject', roles: ['platform_owner'] }
  );
  assert.deepEqual(writes[0], {
    logo_blurhash: HASH,
    banner_blurhash: null,
    updated_by_issuer: 'issuer',
    updated_by_subject: 'subject',
  });
  assert.equal(saved.logoBlurhash, HASH);
  assert.equal(saved.bannerBlurhash, null);
  // A non-text blurhash in the jsonb gallery is left out.
  assert.deepEqual(saved.gallery, [
    { url: 'https://cdn.example/a.jpg', altText: 'Campo', blurhash: OTHER_HASH },
    { url: 'https://cdn.example/b.jpg', altText: '' },
  ]);
});

test('a new enterprise logo or banner sent without a blurhash drops the old one', async () => {
  const admin = principal('platform_owner');
  const { service, calls } = adminService();
  await service.updateEnterprise(admin, 'r', 'e1', {
    logoUrl: 'https://cdn.example/new-logo.png',
  } as any);
  assert.deepEqual(calls.updateEnterprise[0][1], {
    logoUrl: 'https://cdn.example/new-logo.png',
    logoBlurhash: null,
  });

  await service.updateEnterprise(admin, 'r', 'e1', {
    bannerUrl: 'https://cdn.example/new-banner.jpg',
    bannerBlurhash: HASH,
  } as any);
  assert.deepEqual(calls.updateEnterprise[1][1], {
    bannerUrl: 'https://cdn.example/new-banner.jpg',
    bannerBlurhash: HASH,
  });

  // Removing the logo clears both; resending the same logo keeps its blurhash.
  await service.updateEnterprise(admin, 'r', 'e1', { logoUrl: '' } as any);
  assert.deepEqual(calls.updateEnterprise[2][1], { logoUrl: null, logoBlurhash: null });
  await service.updateEnterprise(admin, 'r', 'e1', { logoUrl: enterprise.logoUrl } as any);
  assert.deepEqual(calls.updateEnterprise[3][1], { logoUrl: enterprise.logoUrl });
  await service.updateEnterprise(admin, 'r', 'e1', { bannerBlurhash: '' } as any);
  assert.deepEqual(calls.updateEnterprise[4][1], { bannerBlurhash: null });
});

test('project media saves its blurhash, and a new url without one drops the old one', async () => {
  const admin = principal('platform_owner');
  const { service, calls } = adminService();
  const input = {
    kind: 'cover',
    url: 'https://cdn.example/cover.jpg',
    altText: { es: 'Portada' },
    blurhash: HASH,
  };
  await service.createMedia(admin, 'r', 'p1', input as any);
  assert.equal((calls.createMedia[0][1] as Record<string, unknown>).blurhash, HASH);

  await service.updateMedia(admin, 'r', 'p1', 'm1', { url: 'https://cdn.example/new.jpg' } as any);
  assert.deepEqual(calls.updateMedia[0][2], {
    url: 'https://cdn.example/new.jpg',
    blurhash: null,
  });
  await service.updateMedia(admin, 'r', 'p1', 'm1', {
    url: 'https://cdn.example/new.jpg',
    blurhash: OTHER_HASH,
  } as any);
  assert.equal((calls.updateMedia[1][2] as Record<string, unknown>).blurhash, OTHER_HASH);
  // Same url, or no url at all: the stored blurhash stays.
  await service.updateMedia(admin, 'r', 'p1', 'm1', { url: media().url, sortOrder: 2 } as any);
  assert.equal('blurhash' in (calls.updateMedia[2][2] as Record<string, unknown>), false);
  await service.updateMedia(admin, 'r', 'p1', 'm1', { sortOrder: 3 } as any);
  assert.equal('blurhash' in (calls.updateMedia[3][2] as Record<string, unknown>), false);
});

test('public enterprises return the logo, banner and gallery blurhash when they have one', async () => {
  const detail = await publicService({
    ...enterprise,
    gallery: [
      { url: 'https://cdn.example/a.jpg', altText: 'Campo', blurhash: OTHER_HASH },
      { url: 'https://cdn.example/b.jpg', altText: 'Green' },
    ],
  }).findEnterpriseBySlug(enterprise.slug, 'es');
  assert.deepEqual(detail.logo, {
    url: 'https://cdn.example/logo.png',
    altText: 'Swing Golf Colombia',
    blurhash: HASH,
  });
  assert.equal(detail.bannerBlurhash, OTHER_HASH);
  assert.deepEqual(detail.gallery, [
    { url: 'https://cdn.example/a.jpg', altText: 'Campo', blurhash: OTHER_HASH },
    { url: 'https://cdn.example/b.jpg', altText: 'Green' },
  ]);

  // No blurhash: the fields are left out. No banner: no banner blurhash either.
  const plain = await publicService({
    ...enterprise,
    logoBlurhash: null,
    bannerUrl: 'http://cdn.example/unsafe.jpg',
  }).findEnterpriseBySlug(enterprise.slug, 'es');
  assert.deepEqual(plain.logo, {
    url: 'https://cdn.example/logo.png',
    altText: 'Swing Golf Colombia',
  });
  assert.equal('bannerBlurhash' in plain, false);
});

test('a borrowed project logo brings its blurhash, and project media keep theirs', async () => {
  const logo = media({ id: 'logo', kind: 'logo', url: 'https://cdn.example/p-logo.png' });
  const detail = await publicService({ ...enterprise, logoUrl: null, logoBlurhash: null }, [
    logo,
    media({ blurhash: null }),
  ]).findEnterpriseBySlug(enterprise.slug, 'es');
  assert.deepEqual(detail.logo, {
    url: 'https://cdn.example/p-logo.png',
    altText: 'Portada',
    blurhash: HASH,
  });
  assert.deepEqual(
    detail.projects[0].media.map((item) => item.blurhash),
    [HASH, null]
  );
});
