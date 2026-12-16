/* eslint-disable @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access */
import {
  activeDiscoverFilterCount,
  applyDiscoverFilters,
  discoverFacets,
  discoverItemRoute,
  emptyDiscoverFilters,
  enterpriseToDiscoverItem,
  filterDiscoverItems,
  interleave,
  isDiscoverFilter,
  projectToDiscoverItem,
} from '../discoverCatalog';
import type { DiscoverItem } from '../types';

const project = {
  id: 'p1',
  slug: 'rio-gaira',
  title: 'Fundación Río Gaira',
  place: 'Santa Marta',
  categoryCode: 'conservation',
  status: 'active' as const,
  theme: 'Agua',
  description: 'Cuida la cuenca del río',
  waysToContribute: [],
  imageUrl: 'https://cdn.example/cover.png',
  imageBlurhash: 'LKO2',
  logoUrl: null,
  region: 'Magdalena',
  videoUrl: null,
  canvaUrl: null,
};

const item = (overrides: Partial<DiscoverItem>): DiscoverItem => ({
  kind: 'project',
  slug: 'slug',
  title: 'Title',
  place: null,
  summary: null,
  imageUrl: null,
  imageBlurhash: null,
  logoUrl: null,
  category: null,
  sector: null,
  region: null,
  ...overrides,
});

describe('discoverCatalog', () => {
  it('reduces a project to its discovery card', () => {
    expect(projectToDiscoverItem(project)).toEqual({
      kind: 'project',
      slug: 'rio-gaira',
      title: 'Fundación Río Gaira',
      place: 'Santa Marta',
      summary: 'Cuida la cuenca del río',
      imageUrl: 'https://cdn.example/cover.png',
      imageBlurhash: 'LKO2',
      logoUrl: null,
      category: 'conservation',
      sector: null,
      region: 'Magdalena',
    });
  });

  it('reduces an enterprise, hiding placeholders and preferring the city', () => {
    const enterprise = {
      id: 'e1',
      slug: 'taybo',
      displayName: 'Hoteles Taybo',
      logo: { url: 'https://cdn.example/logo.png', altText: 'Taybo' },
      countryCode: 'CO',
      websiteUrl: null,
      projectCount: 1,
      description: 'POR CONFIRMAR',
      sector: 'Hoteles',
      location: { municipality: 'Santa Marta', department: 'Magdalena' },
      bannerUrl: null,
    };
    expect(enterpriseToDiscoverItem(enterprise, 'es')).toEqual({
      kind: 'enterprise',
      slug: 'taybo',
      title: 'Hoteles Taybo',
      place: 'Santa Marta',
      summary: 'Hoteles',
      imageUrl: null,
      imageBlurhash: null,
      logoUrl: 'https://cdn.example/logo.png',
      category: null,
      sector: 'Hoteles',
      region: 'Magdalena',
    });
    expect(
      enterpriseToDiscoverItem({ ...enterprise, logo: null, sector: null }, 'es').summary
    ).toBeNull();
  });

  it('alternates two lists, keeping what is left of the longer one', () => {
    expect(interleave<number | string>([1, 2, 3], ['a'])).toEqual([1, 'a', 2, 3]);
    expect(interleave([], ['a', 'b'])).toEqual(['a', 'b']);
  });

  it('matches every word, ignoring case and accents, within the chosen kind', () => {
    const items = [
      item({ slug: 'a', title: 'Fundación Batis', place: 'Puerto Colombia' }),
      item({ slug: 'b', kind: 'enterprise', title: 'Swing Golf', place: 'Bogotá' }),
      item({ slug: 'c', title: 'Granja', summary: 'Restauración del bosque' }),
    ];
    expect(filterDiscoverItems(items, '', 'all')).toHaveLength(3);
    expect(filterDiscoverItems(items, 'BOGOTA', 'all').map((i) => i.slug)).toEqual(['b']);
    expect(filterDiscoverItems(items, 'restauracion bosque', 'all').map((i) => i.slug)).toEqual([
      'c',
    ]);
    expect(filterDiscoverItems(items, 'fundacion golf', 'all')).toHaveLength(0);
    expect(filterDiscoverItems(items, '', 'enterprise').map((i) => i.slug)).toEqual(['b']);
  });

  it('also finds a profile by its region or sector', () => {
    const items = [
      item({ slug: 'a', region: 'Antioquia' }),
      item({ slug: 'b', kind: 'enterprise', sector: 'Hotelería' }),
    ];
    expect(filterDiscoverItems(items, 'antioquia', 'all').map((i) => i.slug)).toEqual(['a']);
    expect(filterDiscoverItems(items, 'hoteleria', 'all').map((i) => i.slug)).toEqual(['b']);
  });

  describe('drawer filters', () => {
    const catalog = [
      item({ slug: 'batis', title: 'Batis', category: 'conservation', region: 'Atlántico' }),
      item({ slug: 'tapegua', title: 'Tapegua', category: 'community', region: 'Antioquia' }),
      item({
        slug: 'taybo',
        kind: 'enterprise',
        title: 'Taybo',
        sector: 'Hotelería',
        region: 'Magdalena',
      }),
      item({
        slug: 'agro',
        kind: 'enterprise',
        title: 'Agro',
        sector: 'Agropecuario',
        region: 'Antioquia',
      }),
      item({ slug: 'eco', title: 'Eco', category: 'conservation' }),
    ];
    const slugs = (filters: Parameters<typeof applyDiscoverFilters>[1]): string[] =>
      applyDiscoverFilters(catalog, filters).map((i) => i.slug);

    it('keeps everything, in catalog order, with no filters', () => {
      expect(slugs(emptyDiscoverFilters())).toEqual(['batis', 'tapegua', 'taybo', 'agro', 'eco']);
      expect(activeDiscoverFilterCount(emptyDiscoverFilters())).toBe(0);
    });

    it('narrows by kind and by region', () => {
      expect(slugs(emptyDiscoverFilters('enterprise'))).toEqual(['taybo', 'agro']);
      expect(slugs({ ...emptyDiscoverFilters(), regions: ['Antioquia', 'Magdalena'] })).toEqual([
        'tapegua',
        'taybo',
        'agro',
      ]);
    });

    it('keeps projects of the chosen categories and companies of the chosen sectors', () => {
      expect(slugs({ ...emptyDiscoverFilters(), categories: ['conservation'] })).toEqual([
        'batis',
        'eco',
      ]);
      const both = { ...emptyDiscoverFilters(), categories: ['community'], sectors: ['Hotelería'] };
      expect(slugs(both)).toEqual(['tapegua', 'taybo']);
      expect(activeDiscoverFilterCount({ ...both, kind: 'project', regions: ['Antioquia'] })).toBe(
        4
      );
    });

    it('sorts by name both ways', () => {
      expect(slugs({ ...emptyDiscoverFilters(), sort: 'az' })).toEqual([
        'agro',
        'batis',
        'eco',
        'tapegua',
        'taybo',
      ]);
      expect(slugs({ ...emptyDiscoverFilters(), sort: 'za' })[0]).toBe('taybo');
    });

    it('counts the options each filter offers, most common first', () => {
      const facets = discoverFacets(catalog);
      expect(facets.kinds).toEqual({ all: 5, project: 3, enterprise: 2 });
      expect(facets.regions[0]).toEqual({ value: 'Antioquia', count: 2 });
      expect(facets.regions).toHaveLength(3);
      expect(facets.categories).toEqual([
        { value: 'conservation', count: 2 },
        { value: 'community', count: 1 },
      ]);
      expect(facets.sectors.map((option) => option.value)).toEqual(['Agropecuario', 'Hotelería']);
    });
  });

  it('links each kind to its public profile', () => {
    expect(discoverItemRoute(item({ slug: 'x' }))).toEqual({
      pathname: '/explore/[slug]',
      params: { slug: 'x' },
    });
    expect(discoverItemRoute(item({ kind: 'enterprise', slug: 'y' }))).toEqual({
      pathname: '/explore/enterprise/[slug]',
      params: { slug: 'y' },
    });
  });

  it('accepts only known filters from a link', () => {
    expect(isDiscoverFilter('project')).toBe(true);
    expect(isDiscoverFilter('all')).toBe(true);
    expect(isDiscoverFilter('foundation')).toBe(false);
    expect(isDiscoverFilter(undefined)).toBe(false);
  });
});
