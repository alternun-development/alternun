/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return */
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  MarketplaceEnterpriseDetailView,
  loadMarketplaceEnterprise,
} from '../MarketplaceEnterpriseDetail';
import type { MarketplaceEnterpriseDetail } from '../types';
import ProgressiveImage from '../../common/ProgressiveImage';

jest.mock('@alternun/ui', () => ({
  useTheme: () => ({
    theme: new Proxy({}, { get: (_target, key) => (key === 'isDark' ? false : '#000') }),
  }),
}));
jest.mock('../../onboarding/AirsIntroVideoCard', () => ({
  __esModule: true,
  default: 'MockVideoCard',
}));
jest.mock('../MarketplaceProjectComments', () => ({ __esModule: true, default: () => null }));
// Honor awards load on their own and have their own tests.
jest.mock('../../honorAwards/HonorAwardsSection', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../../honorAwards/HonorAwardCatalogSection', () => ({
  __esModule: true,
  default: () => null,
}));

const palette = {
  background: '#fff',
  surface: '#fff',
  border: '#ddd',
  text: '#111',
  muted: '#666',
  primary: '#087f63',
  primaryDeep: '#075440',
  fill: '#0f766e',
  mist: '#eee',
};
const t = ((key: string): string => key) as never;
const detail: MarketplaceEnterpriseDetail = {
  id: 'enterprise-1',
  slug: 'swing-golf-colombia',
  displayName: 'Swing Golf Colombia',
  logo: null,
  countryCode: 'CO',
  websiteUrl: null,
  projectCount: 1,
  projects: [],
};

async function renderDetail(
  enterprise: MarketplaceEnterpriseDetail,
  props: Partial<React.ComponentProps<typeof MarketplaceEnterpriseDetailView>> = {}
): Promise<ReactTestRenderer> {
  let renderer: ReactTestRenderer | undefined;
  await act(async () => {
    renderer = create(
      <MarketplaceEnterpriseDetailView
        slug={enterprise.slug}
        locale='es'
        palette={palette}
        t={t}
        loader={() => Promise.resolve(enterprise)}
        onBack={() => undefined}
        onOpenProject={jest.fn()}
        {...props}
      />
    );
    await Promise.resolve();
  });
  return renderer!;
}

const HASH = 'LEHV6nWB2yk8pyo0adR*.7kCMdnj';

describe('Enterprise page gallery', () => {
  afterEach(() => jest.restoreAllMocks());

  it('keeps only safe https photos from the API, and accepts responses without a gallery', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          ...detail,
          gallery: [
            { url: 'https://cdn.example/salida.jpg', altText: 'Salida del hoyo 1', blurhash: HASH },
            { url: 'http://cdn.example/insegura.jpg', altText: 'Insegura' },
          ],
        }),
    } as Response);
    expect((await loadMarketplaceEnterprise(detail.slug, 'en')).gallery).toEqual([
      { url: 'https://cdn.example/salida.jpg', altText: 'Salida del hoyo 1', blurhash: HASH },
    ]);
    expect(fetchMock.mock.calls[0][0]).toContain('/v1/enterprises/swing-golf-colombia?locale=en');

    fetchMock.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(detail) } as Response);
    expect((await loadMarketplaceEnterprise(detail.slug, 'es')).gallery).toEqual([]);
  });

  it('shows the photos in order, named after the enterprise when they have no description', async () => {
    const renderer = await renderDetail({
      ...detail,
      gallery: [
        { url: 'https://cdn.example/salida.jpg', altText: 'Salida del hoyo 1', blurhash: HASH },
        { url: 'https://cdn.example/green.jpg', altText: '' },
      ],
    });
    const gallery = renderer.root.findByProps({ testID: 'enterprise-detail-gallery' });
    // The slider lays the photos out once it knows its width.
    void act(() => {
      gallery
        .findByProps({ testID: 'gallery-slider' })
        .props.onLayout({ nativeEvent: { layout: { width: 400 } } });
    });
    // Each photo loads with its own blurred preview when it has one.
    const photos = gallery.findAllByType(ProgressiveImage);
    expect(
      photos.map((node) => [
        node.props.source.uri,
        node.props.accessibilityLabel,
        node.props.blurhash,
      ])
    ).toEqual([
      ['https://cdn.example/salida.jpg', 'Salida del hoyo 1', HASH],
      ['https://cdn.example/green.jpg', 'Swing Golf Colombia', undefined],
    ]);
    // The photos pass on their own: unmount so the timer stops with the test.
    void act(() => renderer.unmount());
  });

  it('hides the gallery when there are no photos', async () => {
    const renderer = await renderDetail({ ...detail, gallery: [] });
    expect(renderer.root.findAllByProps({ testID: 'enterprise-detail-gallery' })).toHaveLength(0);
  });
});

function textOf(node: { children: unknown[] }): string {
  return node.children
    .map((child) => (typeof child === 'string' ? child : textOf(child as { children: unknown[] })))
    .join('');
}

describe('Enterprise page header', () => {
  it('closes the header with the website link, under the name, status and place', async () => {
    const openUrl = jest.fn(() => Promise.resolve());
    const renderer = await renderDetail(
      {
        ...detail,
        websiteUrl: 'https://swinggolf.example',
        partnershipStatus: 'in_conversation',
        location: { municipality: 'Sabaneta' },
      },
      { openUrl }
    );
    const order = (testID: string): number =>
      JSON.stringify(renderer.toJSON()).indexOf(`"testID":"${testID}"`);
    const name = JSON.stringify(renderer.toJSON()).indexOf('Swing Golf Colombia');
    expect(name).toBeGreaterThan(-1);
    expect(order('profile-partnership')).toBeGreaterThan(name);
    expect(order('enterprise-detail-place')).toBeGreaterThan(order('profile-partnership'));
    expect(order('enterprise-detail-website')).toBeGreaterThan(order('enterprise-detail-place'));
    expect(renderer.root.findAllByProps({ testID: 'enterprise-detail-title-row' })).toHaveLength(0);
    const link = renderer.root.findByProps({ testID: 'enterprise-detail-website' });
    expect(link.props.accessibilityRole).toBe('link');
    expect(link.props.accessibilityLabel).toBe('explorer.enterprises.detail.website');
    expect(textOf(link)).toBe('explorer.enterprises.detail.website');
    void act(() => {
      link.props.onPress();
    });
    expect(openUrl).toHaveBeenCalledWith('https://swinggolf.example');
  });

  it('shows no website link without a website', async () => {
    const renderer = await renderDetail(detail);
    expect(renderer.root.findAllByProps({ testID: 'enterprise-detail-website' })).toHaveLength(0);
  });

  it('keeps the way back at the top while the page scrolls', async () => {
    const renderer = await renderDetail(detail);
    const scroll = renderer.root.findAll(
      (n) => n.props.testID === 'enterprise-detail' && n.props.stickyHeaderIndices !== undefined
    )[0];
    expect(scroll.props.stickyHeaderIndices).toEqual([0]);
    const first = React.Children.toArray(
      scroll.props.children as React.ReactNode
    )[0] as React.ReactElement<{
      testID?: string;
    }>;
    expect(first.props.testID).toBe('enterprise-detail-back-bar');
    const bar = renderer.root.findAll((n) => n.props.testID === 'enterprise-detail-back-bar')[0];
    expect(
      bar.findAll((n) => n.props.children === 'explorer.enterprises.detail.back').length
    ).toBeGreaterThan(0);
  });
});

const brand = {
  id: 'beach-1',
  slug: 'hotel-taybo-beach',
  displayName: 'Hotel Taybo Beach',
  description: 'Hotel frente al mar.',
  sector: 'Hotelería',
  logoUrl: 'https://cdn.example/beach.png',
  bannerUrl: null,
  location: {},
  websiteUrl: null,
  publicContact: {},
  medalCount: 2,
  medals: [],
};

describe('Enterprise sub-brands', () => {
  afterEach(() => jest.restoreAllMocks());

  it('reads sub-brands and the parent safely, and still accepts older responses', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          ...detail,
          projectCount: 0,
          subBrands: [
            { ...brand, logoUrl: 'http://cdn.example/unsafe.png', medalCount: undefined },
            { id: 'broken' },
            'x',
          ],
          parentEnterprise: {
            slug: 'hoteles-taybo',
            displayName: 'Hoteles Taybo',
            logoUrl: 'http://cdn.example/taybo.png',
          },
        }),
    } as Response);
    const loaded = await loadMarketplaceEnterprise('hotel-taybo-beach', 'es');
    expect(loaded.subBrands).toEqual([{ ...brand, logoUrl: null, medalCount: 0 }]);
    expect(loaded.parentEnterprise).toEqual({
      slug: 'hoteles-taybo',
      displayName: 'Hoteles Taybo',
      logoUrl: null,
    });

    fetchMock.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(detail) } as Response);
    const older = await loadMarketplaceEnterprise(detail.slug, 'es');
    expect(older.subBrands).toEqual([]);
    expect(older.parentEnterprise).toBeNull();
  });

  it('lists the brands of a main enterprise and opens each one', async () => {
    const onOpenEnterprise = jest.fn();
    const renderer = await renderDetail(
      { ...detail, slug: 'hoteles-taybo', subBrands: [brand] },
      { onOpenEnterprise }
    );
    const section = renderer.root.findByProps({ testID: 'profile-sub-brands' });
    expect(textOf(section)).toContain('explorer.enterprises.detail.subBrands');
    void act(() => {
      section.findByProps({ testID: 'profile-sub-brand-hotel-taybo-beach' }).props.onPress();
    });
    expect(onOpenEnterprise).toHaveBeenCalledWith('hotel-taybo-beach');
    // No projects of its own: the projects section is left out.
    expect(renderer.root.findAllByProps({ testID: 'enterprise-detail-projects' })).toHaveLength(0);
  });

  it('links a sub-brand to its main enterprise', async () => {
    const onOpenEnterprise = jest.fn();
    const named = ((key: string, params?: { name?: string }) =>
      params?.name ? `${key}:${params.name}` : key) as never;
    const renderer = await renderDetail(
      {
        ...detail,
        slug: 'hotel-taybo-beach',
        parentEnterprise: { slug: 'hoteles-taybo', displayName: 'Hoteles Taybo', logoUrl: null },
      },
      { onOpenEnterprise, t: named }
    );
    const link = renderer.root.findByProps({ testID: 'enterprise-detail-parent' });
    expect(link.props.accessibilityRole).toBe('link');
    expect(textOf(link)).toBe('explorer.enterprises.detail.partOf:Hoteles Taybo');
    void act(() => {
      link.props.onPress();
    });
    expect(onOpenEnterprise).toHaveBeenCalledWith('hoteles-taybo');
  });

  it('shows no brand links when the screen cannot open other enterprise pages', async () => {
    const renderer = await renderDetail({
      ...detail,
      subBrands: [brand],
      parentEnterprise: { slug: 'hoteles-taybo', displayName: 'Hoteles Taybo', logoUrl: null },
    });
    expect(renderer.root.findAllByProps({ testID: 'profile-sub-brands' })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ testID: 'enterprise-detail-parent' })).toHaveLength(0);
  });
});
