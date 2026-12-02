import type { sendAirsEmail } from '../airs/airs.email';

/** Days of the "recent" window the report highlights; totals are always up to now. */
export type ActivityReportPeriod = 7 | 30 | 90;

export interface ActivityReportAmount {
  /** Airs ledger source (referral_bonus, compensation, ...) or Airs report status. */
  key: string;
  count: number;
  airs: number;
}

export interface ActivityReportTotals {
  people: number;
  peopleRecent: number;
  airsIssued: number;
  airsIssuedRecent: number;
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

/** Counts and sums of the whole marketplace; never personal data. */
export interface ActivityReport {
  generatedAt: string;
  since: string;
  periodDays: ActivityReportPeriod;
  /** False on testnet, where the email says the data is not production data. */
  production: boolean;
  totals: ActivityReportTotals;
  projects: ActivityReportProject[];
  enterprises: ActivityReportEnterprise[];
}

export interface ActivityReportRecipient {
  email: string;
  role: string;
}

export interface ActivityReportSendInput {
  days?: number;
  adminEmails?: readonly string[];
  extraEmails?: readonly string[];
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
