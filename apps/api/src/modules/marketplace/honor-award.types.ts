/** Honor awards ("Galardones de honor"): special medals and trophies for people and allies. */

export const HONOR_AWARD_TIERS = ['generic', 'gold', 'silver', 'bronze'] as const;
export const HONOR_AWARD_KINDS = ['medal', 'trophy'] as const;
export const HONOR_AWARD_AUDIENCES = ['user', 'enterprise'] as const;

export type HonorAwardTier = (typeof HONOR_AWARD_TIERS)[number];
export type HonorAwardKind = (typeof HONOR_AWARD_KINDS)[number];
export type HonorAwardAudience = (typeof HONOR_AWARD_AUDIENCES)[number];
export type HonorAwardStatus = 'pending' | 'claimed' | 'revoked';
export type HonorAwardSource = 'manual' | 'project_medal';

/** The design of one award: what it looks like, who can get it and what it is tied to. */
export interface HonorAwardRecipeRecord {
  id: string;
  kind: HonorAwardKind;
  tier: HonorAwardTier;
  audience: HonorAwardAudience;
  title: string;
  classification: string | null;
  purpose: string | null;
  eventName: string | null;
  eventYear: number | null;
  /** Dates as the card back prints them, e.g. "Noviembre 21 y 22 - 2026". */
  eventDates: string | null;
  venueName: string | null;
  venueLocation: string | null;
  airsAmount: number;
  badgeImageUrl: string | null;
  frontImageUrl: string | null;
  backImageUrl: string | null;
  /** Built-in art the app draws when there is no image, e.g. "golf_mangrove" or "coast". */
  artPreset: string | null;
  projectId: string | null;
  partnerEnterpriseId: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface HonorAwardRecipeInput {
  kind?: HonorAwardKind;
  tier?: HonorAwardTier;
  audience?: HonorAwardAudience;
  title?: string;
  classification?: string | null;
  purpose?: string | null;
  eventName?: string | null;
  eventYear?: number | null;
  eventDates?: string | null;
  venueName?: string | null;
  venueLocation?: string | null;
  airsAmount?: number;
  badgeImageUrl?: string | null;
  frontImageUrl?: string | null;
  backImageUrl?: string | null;
  artPreset?: string | null;
  projectId?: string | null;
  partnerEnterpriseId?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}

export type CreateHonorAwardRecipeInput = HonorAwardRecipeInput & { title: string };

export interface HonorAwardGrantRecord {
  id: string;
  recipeId: string;
  recipientType: HonorAwardAudience;
  userId: string | null;
  enterpriseId: string | null;
  status: HonorAwardStatus;
  source: HonorAwardSource;
  /** For example a hotel reservation number: one grant per stay. */
  reference: string | null;
  note: string | null;
  awardedAt: string;
  claimedAt: string | null;
  revokedAt: string | null;
}

/** Who receives a grant: a person by the email of their account, or an enterprise. */
export type HonorAwardRecipientInput =
  | { recipientType: 'user'; email: string; reference?: string; note?: string }
  | { recipientType: 'enterprise'; enterpriseId: string; note?: string };

/**
 * An ally gives one of its own honor awards to a person, e.g. a hotel medal for a stay. With a
 * product, the product says the award and the Airs per night; without one, the award is chosen
 * and the Airs are typed (only by those who can send Airs reports).
 */
export interface EnterpriseHonorAwardGrantInput {
  /** A desk product of the ally: gives its honor award and its Airs per unit (night). */
  productId?: string;
  /** The award, when there is no product. */
  recipeId?: string;
  email: string;
  /** Needed when the email has no Airs account yet: the Airs wait for them to sign up. */
  recipientName?: string;
  reference?: string;
  /** Nights of a stay (1 to 30): the Airs are given per night, the medal once. Default 1. */
  nights?: number;
  /** Airs typed at the desk, without a product. Without it, the award's Airs per night. */
  airsAmount?: number;
  /**
   * Only the Airs, without the award (the person already holds it, or it is not given): the
   * award still says the mission and the Airs per night. Without a product only.
   */
  withoutAward?: boolean;
  note?: string;
}

/** A product the ally desk can give: its honor award and the Airs one unit (night) gives. */
export interface HonorAwardDeskProduct {
  id: string;
  enterpriseId: string;
  name: string;
  /** The award's Airs: one night gives what the award's card shows. */
  airsPerUnit: number;
  recipeId: string;
}

/** What the ally desk offers to the signed-in team member. */
export interface HonorAwardDesk {
  products: HonorAwardDeskProduct[];
  /** Whether they may give an award without a product, typing the Airs (and use claim codes). */
  manualAirs: boolean;
  /** The awards the desk gives, with their project and ally: the card the person will see. */
  awards: HonorAwardCatalogItem[];
  /** Whether they may change an award's Airs per night (Alternun's admins); others only see it. */
  canEditAirs: boolean;
}

/**
 * What a send did. An award with Airs goes through an Airs report (limits, approvers, ledger,
 * email): "released" means credited and the award is waiting to be claimed in the app,
 * "pending_approval" waits for an approver, "awaiting_claim" waits for the person to sign up.
 */
export type HonorAwardSendResult =
  | { kind: 'grant'; grantId: string }
  | { kind: 'airs_report'; reportId: string; reportStatus: string; airsAmount: number };

/** A claim code as its ally's team sees it; the code itself is shown only once. */
export interface HonorAwardClaimCodeRecord {
  id: string;
  recipeId: string;
  recipeTitle: string;
  recipeEventName: string | null;
  enterpriseId: string;
  /** Last four characters, to tell codes apart. */
  hint: string;
  label: string | null;
  maxRedemptions: number;
  redemptionCount: number;
  startsAt: string;
  expiresAt: string;
  createdAt: string;
  revokedAt: string | null;
}

export interface HonorAwardClaimCodeInput {
  recipeId: string;
  label?: string;
  maxRedemptions: number;
  /** Days the code stays valid from now (1 to 365). */
  validDays: number;
}

/** The code in clear text travels only in this response. */
export interface HonorAwardClaimCodeCreated {
  code: string;
  record: HonorAwardClaimCodeRecord;
}

export interface HonorAwardRedeemResult {
  recipeId: string;
  airsAmount: number;
  /** null for an award without Airs (given directly). */
  reportStatus: string | null;
  /** The award to claim in the app, when it was given right away. */
  grantId: string | null;
}

/** How many honor awards of an ally a person holds (for example hotel stays). */
export interface HonorAwardGuestSummary {
  found: boolean;
  total: number;
  byRecipe: Array<{ recipeId: string; title: string; count: number }>;
}

export interface HonorAwardProjectSummary {
  id: string;
  slug: string;
  title: string;
  /** Where the project is, from its content in the default locale. */
  location: string | null;
  description: string | null;
}

export interface HonorAwardPartnerSummary {
  id: string;
  slug: string;
  displayName: string;
  description: string | null;
  logoUrl: string | null;
  /** Blurhash of the logo, shown blurred while it loads. */
  logoBlurhash?: string | null;
  websiteUrl: string | null;
  /** ISO country of the ally, shown under its name on the card (e.g. "CO"). */
  countryCode: string | null;
}

/** A medal for people the person does not hold yet: shown locked in their legacy. */
export type HonorAwardCatalogItem = Pick<HonorAwardView, 'recipe' | 'project' | 'partner'>;

/** An award as the app shows it: the grant with its recipe, project and ally. */
export interface HonorAwardView {
  id: string;
  status: Exclude<HonorAwardStatus, 'revoked'>;
  awardedAt: string;
  claimedAt: string | null;
  recipe: Omit<
    HonorAwardRecipeRecord,
    'isActive' | 'sortOrder' | 'createdAt' | 'updatedAt' | 'projectId' | 'partnerEnterpriseId'
  >;
  project: HonorAwardProjectSummary | null;
  partner: HonorAwardPartnerSummary | null;
}
