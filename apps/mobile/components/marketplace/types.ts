import type { Translator } from '@alternun/i18n';

export type Translate = Translator['t'];

export interface EnterprisePalette {
  surface: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  primaryDeep: string;
  fill: string;
  mist: string;
}

export type PartnershipStatus =
  | 'structuring'
  | 'in_conversation'
  | 'onboarding'
  | 'pilot'
  | 'postponed'
  | 'signed';

/** Public contact values are free text and may be placeholders such as "POR CONFIRMAR". */
export type ProfileContact = Partial<
  Record<'web' | 'email' | 'phone' | 'whatsapp' | 'instagram' | 'facebook', string>
>;

export interface ProfileLocation {
  municipality?: string;
  department?: string;
  address?: string;
  coverage?: string;
}

export interface EnterpriseProduct {
  id: string;
  name: string;
  description: string | null;
  airsMin: number | null;
  airsMax: number | null;
  airsNote: string | null;
}

export interface EnterpriseSite {
  name: string;
  address?: string;
  rooms?: number | null;
  web?: string;
}

export interface EnterpriseEventDetails {
  date?: string;
  venue?: ProfileLocation & { name?: string; web?: string };
}

export interface EnterpriseGalleryImage {
  url: string;
  altText: string;
  /** Blurhash of the photo, shown blurred while it loads. */
  blurhash?: string | null;
}

export interface MarketplaceEnterprise {
  id: string;
  slug: string;
  displayName: string;
  logo: { url: string; altText: string; blurhash?: string | null } | null;
  countryCode: string | null;
  websiteUrl: string | null;
  projectCount: number;
  // Profile fields; optional so older API responses still render.
  kind?: 'company' | 'event';
  sector?: string | null;
  description?: string | null;
  partnershipStatus?: PartnershipStatus;
  location?: ProfileLocation;
  publicContact?: ProfileContact;
  bannerUrl?: string | null;
  bannerBlurhash?: string | null;
  gallery?: EnterpriseGalleryImage[];
  eventDetails?: EnterpriseEventDetails;
  sites?: EnterpriseSite[];
  products?: EnterpriseProduct[];
}

export interface MarketplaceProjectMedia {
  id: string;
  kind: 'logo' | 'cover' | 'gallery_image' | 'video' | 'canva';
  url: string;
  embedUrl: string | null;
  altText: Record<string, string>;
  caption: Record<string, string>;
  sortOrder: number;
  isActive: boolean;
  blurhash?: string | null;
}

export interface MarketplacePublicProject {
  id: string;
  slug: string;
  status: 'published';
  categoryCode: string;
  locale: string;
  availableLocales: string[];
  title: string;
  location: string;
  theme: string;
  description: string;
  waysToContribute: string[];
  alternateName?: string | null;
  partnershipStatus?: PartnershipStatus;
  locationDetails?: ProfileLocation;
  publicContact?: ProfileContact;
  /** `listed: false`: the owner has no public page (Alternun itself), so no link is shown. */
  enterprise: { id?: string; slug: string; displayName: string; listed?: boolean };
  media: MarketplaceProjectMedia[];
  /** Enterprises that back the project besides its owner, e.g. a hotel group for a foundation. */
  allies?: MarketplaceProjectAlly[];
}

/** An enterprise that backs a project, linked from the project page. */
export interface MarketplaceProjectAlly {
  slug: string;
  displayName: string;
  sector?: string | null;
  logoUrl?: string | null;
  logoBlurhash?: string;
  /** owner, operator, sponsor or partner. */
  relation: string;
}

export interface DetailPalette {
  background: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  primaryDeep: string;
  fill: string;
  mist: string;
}

/** An active medal for people that a sub-brand backs. */
export interface EnterpriseSubBrandMedal {
  id: string;
  kind: 'medal' | 'trophy';
  tier: 'generic' | 'gold' | 'silver' | 'bronze';
  title: string;
  eventName: string | null;
  airsAmount: number;
  badgeImageUrl: string | null;
  artPreset: string | null;
}

/** A brand of a main enterprise (e.g. a hotel of a hotel group), shown as a card on its page. */
export interface EnterpriseSubBrand {
  id: string;
  slug: string;
  displayName: string;
  description: string | null;
  sector: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  location: ProfileLocation;
  websiteUrl: string | null;
  publicContact: ProfileContact;
  medalCount: number;
  medals: EnterpriseSubBrandMedal[];
}

/** The main enterprise a sub-brand belongs to. */
export interface ParentEnterprise {
  slug: string;
  displayName: string;
  logoUrl: string | null;
}

export interface MarketplaceEnterpriseDetail extends MarketplaceEnterprise {
  projects: MarketplacePublicProject[];
  // Optional so older API responses still render.
  subBrands?: EnterpriseSubBrand[];
  parentEnterprise?: ParentEnterprise | null;
}

export interface PublicProjectComment {
  displayName: string;
  body: string;
  createdAt: string;
}

export type LoadMarketplaceEnterprises = (
  locale: string,
  signal?: AbortSignal
) => Promise<MarketplaceEnterprise[]>;

/** Explorer enterprise directory layouts: list (3/page), 2x2 grid (4/page), compact (6/page). */
/** Layout of a paginated Explorer directory (projects or enterprises). */
export type DirectoryView = 'list' | 'grid' | 'compact';

/** Which Explorer directory a remembered view belongs to. */
export type DirectoryScope = 'projects' | 'enterprises';

export interface MarketplaceCommentsPage {
  data: PublicProjectComment[];
  page: number;
  perPage: number;
  total: number;
}

/** Structural minimum for Canva embed validation so list media can be checked too. */
export type CanvaEmbedSource = { url: string; embedUrl?: string | null } | undefined;
