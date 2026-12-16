import type { MarketProject } from '../../app/explore.types';
import type { MarketplaceEnterprise } from '../marketplace/types';
import { enterprisePlace, publicValue } from '../marketplace/publicDisplay';
import type {
  DiscoverFacetOption,
  DiscoverFacets,
  DiscoverFilter,
  DiscoverFilters,
  DiscoverItem,
} from './types';

export function projectToDiscoverItem(project: MarketProject): DiscoverItem {
  return {
    kind: 'project',
    slug: project.slug,
    title: project.title,
    place: publicValue(project.place) ?? null,
    summary: publicValue(project.description) ?? null,
    imageUrl: project.imageUrl,
    imageBlurhash: project.imageBlurhash ?? null,
    logoUrl: project.logoUrl ?? null,
    category: project.categoryCode,
    sector: null,
    region: project.region ?? null,
  };
}

export function enterpriseToDiscoverItem(
  enterprise: MarketplaceEnterprise,
  locale: string
): DiscoverItem {
  return {
    kind: 'enterprise',
    slug: enterprise.slug,
    title: enterprise.displayName,
    place: enterprisePlace(enterprise, locale),
    summary: publicValue(enterprise.description) ?? publicValue(enterprise.sector) ?? null,
    imageUrl: enterprise.bannerUrl ?? null,
    imageBlurhash: enterprise.bannerBlurhash ?? null,
    logoUrl: enterprise.logo?.url ?? null,
    category: null,
    sector: publicValue(enterprise.sector) ?? null,
    region: publicValue(enterprise.location?.department) ?? null,
  };
}

/** Alternates projects and enterprises, so a short preview shows both. */
export function interleave<T>(first: readonly T[], second: readonly T[]): T[] {
  const mixed: T[] = [];
  for (let index = 0; index < Math.max(first.length, second.length); index += 1) {
    if (index < first.length) mixed.push(first[index]);
    if (index < second.length) mixed.push(second[index]);
  }
  return mixed;
}

// Case- and accent-insensitive, so "bogota" finds "Bogotá".
function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** Every word of the search must appear in the title, place, region, sector or summary. */
export function filterDiscoverItems(
  items: readonly DiscoverItem[],
  query: string,
  filter: DiscoverFilter
): DiscoverItem[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    if (filter !== 'all' && item.kind !== filter) return false;
    const text = fold(
      [item.title, item.place, item.region, item.sector, item.summary].filter(Boolean).join(' ')
    );
    return words.every((word) => text.includes(word));
  });
}

export function discoverItemRoute(
  item: DiscoverItem
):
  | { pathname: '/explore/[slug]'; params: { slug: string } }
  | { pathname: '/explore/enterprise/[slug]'; params: { slug: string } } {
  return item.kind === 'project'
    ? { pathname: '/explore/[slug]', params: { slug: item.slug } }
    : { pathname: '/explore/enterprise/[slug]', params: { slug: item.slug } };
}

export function isDiscoverFilter(value: unknown): value is DiscoverFilter {
  return value === 'all' || value === 'project' || value === 'enterprise';
}

export function emptyDiscoverFilters(kind: DiscoverFilter = 'all'): DiscoverFilters {
  return { kind, regions: [], categories: [], sectors: [], sort: 'suggested' };
}

/** How many filters narrow the results (the sort order does not count). */
export function activeDiscoverFilterCount(filters: DiscoverFilters): number {
  return (
    (filters.kind === 'all' ? 0 : 1) +
    filters.regions.length +
    filters.categories.length +
    filters.sectors.length
  );
}

/**
 * Applies the drawer's filters and sort. A chosen project category or company sector keeps only
 * the profiles that match one of them (categories apply to projects, sectors to companies).
 */
export function applyDiscoverFilters(
  items: readonly DiscoverItem[],
  filters: DiscoverFilters
): DiscoverItem[] {
  const byTopic = filters.categories.length > 0 || filters.sectors.length > 0;
  const kept = items.filter((item) => {
    if (filters.kind !== 'all' && item.kind !== filters.kind) return false;
    if (filters.regions.length > 0 && !(item.region && filters.regions.includes(item.region)))
      return false;
    if (!byTopic) return true;
    return item.kind === 'project'
      ? Boolean(item.category && filters.categories.includes(item.category))
      : Boolean(item.sector && filters.sectors.includes(item.sector));
  });
  if (filters.sort === 'suggested') return kept;
  const direction = filters.sort === 'az' ? 1 : -1;
  return [...kept].sort(
    (a, b) => direction * a.title.localeCompare(b.title, undefined, { sensitivity: 'base' })
  );
}

function countValues(values: (string | null)[]): DiscoverFacetOption[] {
  const counts = new Map<string, number>();
  values.forEach((value) => {
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  });
  return Array.from(counts, ([value, count]) => ({ value, count })).sort(
    (a, b) => b.count - a.count || a.value.localeCompare(b.value)
  );
}

/** The options each filter offers, with how many of the given results have them. */
export function discoverFacets(items: readonly DiscoverItem[]): DiscoverFacets {
  const projects = items.filter((item) => item.kind === 'project');
  const enterprises = items.filter((item) => item.kind === 'enterprise');
  return {
    kinds: { all: items.length, project: projects.length, enterprise: enterprises.length },
    regions: countValues(items.map((item) => item.region)),
    categories: countValues(projects.map((item) => item.category)),
    sectors: countValues(enterprises.map((item) => item.sector)),
  };
}
