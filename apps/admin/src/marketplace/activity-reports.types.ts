// Shapes of the activity report endpoints. They mirror
// apps/api/src/modules/marketplace/activity-report.types.ts.

export type ActivityReportPeriod = 7 | 30 | 90;

export type ActivityReportScopeKind = 'platform' | 'enterprise' | 'project';

export type ActivityReportScope = {
  kind: ActivityReportScopeKind;
  id: string | null;
  name: string | null;
};

/** An enterprise or project the report can be limited to. */
export type ActivityReportScopeOption = {
  kind: 'enterprise' | 'project';
  id: string;
  name: string;
  parent: string | null;
};

/** What the console asks for: the platform, or one enterprise or project. */
export type ActivityReportScopeChoice =
  | { kind: 'platform' }
  | { kind: 'enterprise' | 'project'; id: string };

export type ActivityReportAmount = {
  key: string;
  count: number;
  airs: number;
};

export type ActivityReportTotals = {
  /** Null outside the platform report. */
  people: number | null;
  peopleRecent: number | null;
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
};

export type ActivityReportProject = {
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
};

export type ActivityReportEnterprise = {
  id: string;
  slug: string;
  name: string;
  status: string;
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
};

export type ActivityReport = {
  generatedAt: string;
  since: string;
  periodDays: ActivityReportPeriod;
  production: boolean;
  scope: ActivityReportScope;
  totals: ActivityReportTotals;
  projects: ActivityReportProject[];
  enterprises: ActivityReportEnterprise[];
};

export type ActivityReportRecipient = {
  email: string;
  role: string;
};

export type ActivityReportSendResult = {
  sent: string[];
  failed: string[];
};

export type ActivityReportKpi = {
  label: string;
  value: string;
};

export type EmailListParse = {
  emails: string[];
  invalid: string[];
};
