import type { ReactNode } from 'react';

export type DiscoverKind = 'project' | 'enterprise';
export type DiscoverFilter = 'all' | DiscoverKind;
export type DiscoverStatus = 'loading' | 'ready' | 'error';
/** Card layout, same names as the explorer's directory views. */
export type DiscoverView = 'grid' | 'list' | 'compact';
/** "suggested" keeps the catalog order (projects and companies alternated). */
export type DiscoverSort = 'suggested' | 'az' | 'za';

/** A published project or enterprise, reduced to what a discovery card shows. */
export interface DiscoverItem {
  kind: DiscoverKind;
  slug: string;
  title: string;
  place: string | null;
  summary: string | null;
  imageUrl: string | null;
  imageBlurhash: string | null;
  logoUrl: string | null;
  /** Project category code (projects only). */
  category: string | null;
  /** Company sector as published (companies only). */
  sector: string | null;
  /** Department/state from the structured location. */
  region: string | null;
}

/** Everything the filters drawer can narrow; the search text is kept apart. */
export interface DiscoverFilters {
  kind: DiscoverFilter;
  regions: string[];
  categories: string[];
  sectors: string[];
  sort: DiscoverSort;
}

export interface DiscoverFacetOption {
  value: string;
  count: number;
}

/** Options the drawer offers, counted over the results of the current search. */
export interface DiscoverFacets {
  kinds: Record<DiscoverFilter, number>;
  regions: DiscoverFacetOption[];
  categories: DiscoverFacetOption[];
  sectors: DiscoverFacetOption[];
}

export interface DiscoverCatalog {
  items: DiscoverItem[];
  status: DiscoverStatus;
  retry: () => void;
}

export interface DiscoverBrowserProps {
  isDark: boolean;
  initialQuery?: string;
  initialFilter?: DiscoverFilter;
  /** Results per page; by default the explorer's size for the view (grid 2 × 2, list 3, compact 6). */
  pageSize?: number;
  /** Opens the full discovery page with the current search. */
  onSeeAll?: (query: string) => void;
  /** Each new value focuses the search field and plays a short highlight. */
  focusRequest?: number;
  /** Shown beside the "Explore all" card, in the same row (stacked on phones). */
  aside?: ReactNode;
}

export interface DiscoverFiltersDrawerProps {
  visible: boolean;
  onClose: () => void;
  isDark: boolean;
  filters: DiscoverFilters;
  onChange: (filters: DiscoverFilters) => void;
  facets: DiscoverFacets;
  resultCount: number;
}

export interface DiscoverResultCardProps {
  item: DiscoverItem;
  isDark: boolean;
  width: number;
  view: DiscoverView;
  kindLabel: string;
  onPress: () => void;
}
