import type { AdminPrincipal } from '../../common/admin-auth/admin-auth.guard';

export const PROJECT_CATEGORIES = [
  'hospitality_ecotourism',
  'conservation',
  'productive_enterprise',
  'regenerative_agriculture',
  'community',
  'education',
  'other',
] as const;
export const PROJECT_STATUSES = ['draft', 'published', 'paused', 'archived'] as const;
export const MEDIA_KINDS = ['logo', 'cover', 'gallery_image', 'video', 'canva'] as const;
export const ACTIVITY_STATUSES = ['draft', 'published', 'paused', 'archived'] as const;
export const ACTIVITY_REPEAT_PERIODS = ['none', 'day', 'week', 'month', 'assignment'] as const;
export const COMMENT_STATUSES = ['pending', 'visible', 'rejected', 'hidden'] as const;
export const ENTERPRISE_KINDS = ['company', 'event'] as const;
export const PARTNERSHIP_STATUSES = [
  'structuring',
  'in_conversation',
  'onboarding',
  'pilot',
  'postponed',
  'signed',
] as const;
export const UPLOAD_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type MediaKind = (typeof MEDIA_KINDS)[number];
export type LocalizedText = Record<string, string>;
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];
export type ActivityRepeatPeriod = (typeof ACTIVITY_REPEAT_PERIODS)[number];
export type CommentStatus = (typeof COMMENT_STATUSES)[number];
export type EnterpriseKind = (typeof ENTERPRISE_KINDS)[number];
export type PartnershipStatus = (typeof PARTNERSHIP_STATUSES)[number];

/** Free-form public contact fields; values may be placeholders such as "POR CONFIRMAR". */
export type PublicContact = Partial<
  Record<'web' | 'email' | 'phone' | 'whatsapp' | 'instagram' | 'facebook' | 'note', string>
>;

export interface ProfileLocation {
  municipality?: string;
  department?: string;
  address?: string;
  note?: string;
  coverage?: string;
}

export interface InternalContact {
  name: string;
  role?: string;
  email?: string;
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
  /** Blurhash of the photo, shown blurred while it loads; left out when there is none. */
  blurhash?: string;
}

/**
 * Public text in other languages, keyed by locale ("en", "th"). Spanish, the default language,
 * stays in the base columns, and each missing field falls back to it.
 */
export type Translations<Field extends string> = Record<string, Partial<Record<Field, string>>>;

export interface EnterpriseProductRecord {
  id: string;
  enterpriseId: string;
  name: string;
  description: string | null;
  airsMin: number | null;
  airsMax: number | null;
  airsNote: string | null;
  /** The honor award the ally desk gives with this product, with its Airs per night. */
  honorRecipeId: string | null;
  translations?: Translations<'name' | 'description' | 'airsNote'>;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PublicEnterpriseProduct = Pick<
  EnterpriseProductRecord,
  'id' | 'name' | 'description' | 'airsMin' | 'airsMax' | 'airsNote'
>;

export interface ProjectCommentRecord {
  id: string;
  projectId: string;
  authorIssuer: string;
  authorSubject: string;
  authorUserId: string;
  authorDisplayName: string;
  body: string;
  status: CommentStatus;
  moderatedByIssuer: string | null;
  moderatedBySubject: string | null;
  moderatedAt: string | null;
  moderationReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicProjectComment {
  displayName: string;
  body: string;
  createdAt: string;
}

export interface VerifiedCommentAuthor {
  issuer: string;
  subject: string;
  userId: string;
  displayName: string;
}

export interface ActivityContentBlock {
  title: string;
  description: string;
}
export type ActivityContent = Record<string, ActivityContentBlock>;

export interface ProjectActivityRecord {
  id: string;
  projectId: string;
  code: string;
  status: ActivityStatus;
  defaultLocale: string;
  content: ActivityContent;
  defaultAirsAmount: number;
  maxAirsPerAward: number;
  repeatPeriod: ActivityRepeatPeriod;
  maxAwardsPerPeriod: number;
  maxAwardsLifetime: number | null;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicProjectActivity {
  id: string;
  projectId: string;
  code: string;
  status: 'published';
  locale: string;
  availableLocales: string[];
  title: string;
  description: string;
  startsAt: string | null;
  endsAt: string | null;
  updatedAt: string;
}

export type ActivityCompletionStatus = 'pending' | 'awarded' | 'rejected' | 'reversed';

export interface ActivityCompletionRecord {
  id: string;
  projectId: string;
  activityId: string;
  userId: string;
  occurrenceKey: string;
  periodKey: string;
  assignmentKey: string | null;
  status: ActivityCompletionStatus;
  completedAt: string;
  evidenceNote: string | null;
  evidenceUrl: string | null;
  awardedAirs: number | null;
  ledgerEntryId: string | null;
  reversalLedgerEntryId: string | null;
  awardedAt: string | null;
  rejectedAt: string | null;
  reversedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AirsAssignmentRecord {
  completionId: string;
  ledgerEntryId?: string;
  reversalLedgerEntryId?: string;
  airsDelta: number;
  idempotent: boolean;
}

export interface ProjectContentBlock {
  title: string;
  location: string;
  theme: string;
  description: string;
  participationCopy?: string;
  ctaLabel?: string;
  waysToContribute: string[];
}
export type ProjectContent = Record<string, ProjectContentBlock>;

export interface EnterpriseRecord {
  id: string;
  /** Hidden from the public pages in production (see hidesTestnetOnly). */
  testnetOnly?: boolean;
  /** Main enterprise of a sub-brand (one level deep); null for a main enterprise. */
  parentEnterpriseId?: string | null;
  slug: string;
  displayName: string;
  legalName: string | null;
  status: 'active' | 'paused' | 'archived';
  countryCode: string | null;
  websiteUrl: string | null;
  sortOrder: number;
  kind: EnterpriseKind;
  sector: string | null;
  description: string | null;
  partnershipStatus: PartnershipStatus;
  location: ProfileLocation;
  publicContact: PublicContact;
  logoUrl: string | null;
  bannerUrl: string | null;
  /** Blurhash of the logo and the banner, shown blurred while they load. */
  logoBlurhash?: string | null;
  bannerBlurhash?: string | null;
  /** Photos of the public page, in display order. */
  gallery?: EnterpriseGalleryImage[];
  translations?: Translations<'sector' | 'description'>;
  eventDetails: EnterpriseEventDetails;
  sites: EnterpriseSite[];
  /** Admin only. */
  internalContacts: InternalContact[];
  /** Admin only. */
  pendingItems: string[];
  /** Admin only. */
  internalNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectRecord {
  id: string;
  enterpriseId: string;
  slug: string;
  status: ProjectStatus;
  categoryCode: string;
  /** Commerce type (hotel, restaurant, ...), or null while none is assigned. */
  projectTypeCode?: string | null;
  /** Whether reports for this project need a document number; true while it has no type. */
  requiresDocumentNumber?: boolean;
  countryCode: string | null;
  timeZone: string;
  defaultLocale: string;
  content: ProjectContent;
  firstPublishedAt: string | null;
  publishedAt: string | null;
  sortOrder: number;
  alternateName?: string | null;
  partnershipStatus?: PartnershipStatus;
  locationDetails?: ProfileLocation;
  publicContact?: PublicContact;
  /** Admin only. */
  internalContacts?: InternalContact[];
  /** Admin only. */
  pendingItems?: string[];
  /** Admin only. */
  internalNotes?: string | null;
  createdAt: string;
  updatedAt: string;
  enterprises?: Array<{
    enterpriseId: string;
    projectId: string;
    relation: string;
    isPrimary: boolean;
    createdAt: string;
  }>;
  media?: ProjectMediaRecord[];
  createdBy?: { issuer: string; subject: string };
  updatedBy?: { issuer: string; subject: string };
}

export interface ProjectMediaRecord {
  id: string;
  projectId: string;
  kind: MediaKind;
  url: string;
  embedUrl: string | null;
  altText: LocalizedText;
  caption: LocalizedText;
  sortOrder: number;
  isActive: boolean;
  /** Blurhash of an image, shown blurred while it loads. */
  blurhash?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicProject {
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
  participationCopy?: string;
  ctaLabel?: string;
  waysToContribute: string[];
  alternateName: string | null;
  partnershipStatus: PartnershipStatus;
  locationDetails: ProfileLocation;
  publicContact: PublicContact;
  enterprise: {
    id: string;
    slug: string;
    displayName: string;
    countryCode: string | null;
    websiteUrl: string | null;
    /** False when the owner has no public page to link to (Alternun itself, or hidden here). */
    listed: boolean;
  };
  media: ProjectMediaRecord[];
  /**
   * Enterprises that back the project besides its owner (sponsors, partners), visible here,
   * by sort order. Only the project detail returns it.
   */
  allies?: PublicProjectAlly[];
  firstPublishedAt: string;
  updatedAt: string;
}

/** An enterprise that backs a project, as the project page shows it. */
export interface PublicProjectAlly {
  slug: string;
  displayName: string;
  sector: string | null;
  logoUrl: string | null;
  /** Left out when the logo has none. */
  logoBlurhash?: string;
  /** How it relates to the project, e.g. "sponsor". */
  relation: string;
}

export interface PublicEnterprise {
  id: string;
  slug: string;
  displayName: string;
  /** `blurhash` and `bannerBlurhash` are left out when the image has none. */
  logo: { url: string; altText: string; blurhash?: string } | null;
  countryCode: string | null;
  websiteUrl: string | null;
  projectCount: number;
  kind: EnterpriseKind;
  sector: string | null;
  description: string | null;
  partnershipStatus: PartnershipStatus;
  location: ProfileLocation;
  publicContact: PublicContact;
  bannerUrl: string | null;
  bannerBlurhash?: string;
  gallery: EnterpriseGalleryImage[];
  eventDetails: EnterpriseEventDetails;
  sites: EnterpriseSite[];
  products: PublicEnterpriseProduct[];
}

/** An active medal for people that a sub-brand backs (what its "Medals to earn" lists). */
export interface PublicSubBrandMedal {
  id: string;
  kind: 'medal' | 'trophy';
  tier: 'generic' | 'gold' | 'silver' | 'bronze';
  title: string;
  eventName: string | null;
  airsAmount: number;
  badgeImageUrl: string | null;
  artPreset: string | null;
}

/** An honor award a product can give: one backed by the enterprise or a sub-brand of it. */
export type ProductHonorAwardOption = PublicSubBrandMedal & { partnerEnterpriseId: string };

/** A brand of a main enterprise, as a card on the parent's page. */
export interface PublicSubBrand {
  id: string;
  slug: string;
  displayName: string;
  description: string | null;
  sector: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  location: ProfileLocation;
  websiteUrl: string | null;
  publicContact: PublicContact;
  medalCount: number;
  medals: PublicSubBrandMedal[];
}

export interface PublicParentEnterprise {
  slug: string;
  displayName: string;
  logoUrl: string | null;
}

export interface PublicEnterpriseDetail extends PublicEnterprise {
  projects: PublicProject[];
  /** Visible brands of a main enterprise; always empty on a sub-brand. */
  subBrands: PublicSubBrand[];
  /** The main enterprise of a sub-brand; null on a main enterprise. */
  parentEnterprise: PublicParentEnterprise | null;
}

export interface AdminActor {
  issuer: string;
  subject: string;
  roles: readonly string[];
}

export interface ProjectMembershipScope {
  enterpriseId: string;
  projectId: string | null;
  scopeType: 'enterprise' | 'project';
  role: string;
}

export interface ActorReference {
  issuer: string;
  subject: string;
}

export interface ProjectMembershipRecord {
  id: string;
  member: ActorReference;
  memberUserId: string | null;
  enterpriseId: string;
  projectId: string | null;
  scopeType: 'enterprise' | 'project';
  role: 'partner_operator' | 'sub_admin' | 'partner_readonly' | 'project_moderator';
  status: 'active' | 'revoked';
  /** Verified email of the member, when they have signed in. Filled on lists and grants. */
  memberEmail?: string | null;
  grantedBy: ActorReference;
  createdAt: string;
  updatedAt: string;
  revokedAt: string | null;
}

export function actorFromPrincipal(principal: AdminPrincipal): AdminActor {
  return { issuer: principal.iss, subject: principal.sub, roles: principal.roles };
}

export interface AuditInput {
  actor: AdminActor | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  enterpriseId?: string | null;
  projectId?: string | null;
  requestId?: string | null;
  result: 'allowed' | 'denied';
  reasonCode?: string | null;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
}
