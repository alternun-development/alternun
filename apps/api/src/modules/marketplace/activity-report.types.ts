import type { sendAirsEmail } from '../airs/airs.email';

/** Days of the "recent" window the report highlights; totals are always up to now. */
export type ActivityReportPeriod = 7 | 30 | 90;

/**
 * What the report covers: the whole platform, one enterprise (with its sub-brands and the
 * projects they own) or one project.
 */
export type ActivityReportScopeKind = 'platform' | 'enterprise' | 'project';

export interface ActivityReportScope {
  kind: ActivityReportScopeKind;
  id: string | null;
  /** Enterprise or project name; null for the platform. */
  name: string | null;
}

export interface ActivityReportScopeInput {
  enterpriseId?: string;
  projectId?: string;
}

/** An enterprise or project the console can limit the report to. */
export interface ActivityReportScopeOption {
  kind: 'enterprise' | 'project';
  id: string;
  name: string;
  /** Group of a sub-brand. */
  parent: string | null;
}

export interface ActivityReportAmount {
  /** Airs ledger source (referral_bonus, compensation, ...) or Airs report status. */
  key: string;
  count: number;
  airs: number;
}

export interface ActivityReportTotals {
  /** People registered on Airs; null outside the platform report. */
  people: number | null;
  peopleRecent: number | null;
  /** Platform: every Airs credited. Enterprise or project: Airs released through its reports. */
  airsIssued: number;
  airsIssuedRecent: number;
  /** Platform only; empty for an enterprise or a project. */
  airsBySource: ActivityReportAmount[];
  airsReportsByStatus: ActivityReportAmount[];
  medalsAwarded: number;
  medalsAwardedRecent: number;
  honorsPending: number;
  projectClients: number;
  enterpriseClients: number;
  invitationsPending: number;
  codesCreated: number;
  codesRedeemed: number;
  comments: number;
  projects: number;
  projectsPublished: number;
  enterprises: number;
  subBrands: number;
}

export interface ActivityReportProject {
  id: string;
  slug: string;
  title: string;
  status: string;
  owner: string | null;
  allies: string[];
  clients: number;
  clientsRecent: number;
  invitationsPending: number;
  airsReports: number;
  airsReportsPending: number;
  airsReleased: number;
  airsReleasedRecent: number;
  medalsAwarded: number;
  medalsAwardedRecent: number;
  comments: number;
  commentsPending: number;
}

export interface ActivityReportEnterprise {
  id: string;
  slug: string;
  name: string;
  status: string;
  /** Group of a sub-brand; null for a main enterprise. */
  parent: string | null;
  projects: number;
  team: number;
  clients: number;
  clientsRecent: number;
  honorAwards: number;
  honorsGiven: number;
  honorsGivenRecent: number;
  airsThroughHonors: number;
  codesCreated: number;
  codesRedeemed: number;
}

/** Counts and sums only; never personal data. */
export interface ActivityReport {
  generatedAt: string;
  since: string;
  periodDays: ActivityReportPeriod;
  /** False on testnet, where the email says the data is not production data. */
  production: boolean;
  scope: ActivityReportScope;
  totals: ActivityReportTotals;
  projects: ActivityReportProject[];
  enterprises: ActivityReportEnterprise[];
}

export interface ActivityReportRecipient {
  email: string;
  role: string;
}

export interface ActivityReportSendInput extends ActivityReportScopeInput {
  days?: number;
  adminEmails?: readonly string[];
  extraEmails?: readonly string[];
}

/** The app sends the report of one enterprise or one project, never of the platform. */
export type OwnReportScope = { enterpriseId: string } | { projectId: string };

export interface OwnReportSendInput {
  days?: number;
  emails?: readonly string[];
}

export interface ActivityReportSendResult {
  sent: string[];
  failed: string[];
}

export interface ActivityReportEmail {
  subject: string;
  text: string;
  html: string;
}

export type ActivityReportEmailSender = typeof sendAirsEmail;
