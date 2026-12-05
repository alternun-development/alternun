/** What happened, as the API names it; the app translates each kind. */
export type ActivityHistoryKind =
  | 'airs_sent'
  | 'honor_award_sent'
  | 'airs_approved'
  | 'airs_rejected'
  | 'airs_cancelled'
  | 'airs_reversed'
  | 'honor_award_granted'
  | 'honor_award_revoked'
  | 'code_created'
  | 'code_revoked';

export interface ActivityHistoryPerson {
  email: string | null;
  name: string | null;
  /** Authentik username when the person has one. */
  username: string | null;
}

export interface ActivityHistoryActor extends ActivityHistoryPerson {
  roles: string[];
  /** The platform acted on its own, not a team member. */
  system: boolean;
}

export interface ActivityHistoryItem {
  /** Opens the detail. */
  id: string;
  kind: ActivityHistoryKind;
  occurredAt: string;
  actor: ActivityHistoryActor;
  recipient: ActivityHistoryPerson | null;
  amount: number | null;
  /** Airs report status, to translate. */
  status: string | null;
  title: string | null;
  enterpriseName: string | null;
  projectName: string | null;
}

export interface ActivityHistoryPage {
  items: ActivityHistoryItem[];
  hasMore: boolean;
  /** Where the next page starts. */
  nextOffset: number;
}

export interface ActivityHistoryRecipient extends ActivityHistoryPerson {
  hasAccount: boolean;
  /** Who referred this person to Airs, when someone did. */
  referredBy: ActivityHistoryPerson | null;
}

export interface ActivityHistoryDetail {
  item: ActivityHistoryItem;
  recipient: ActivityHistoryRecipient | null;
  report: {
    id: string;
    status: string;
    amount: number;
    concept: string;
    documentNumber: string | null;
    submittedAt: string;
    /** 'auto' when the rules approved it, 'manual' when a person did. */
    decisionKind: string | null;
    decisionReason: string | null;
    releasedAt: string | null;
  } | null;
  award: { title: string; eventName: string | null; nights: number | null } | null;
  grant: {
    status: string;
    /** 'manual' for an award granted by hand, 'project_medal' for one that came with Airs. */
    source: string;
    /** Reference the award was given for, e.g. the hotel reservation number. */
    reference: string | null;
    note: string | null;
    awardedAt: string;
    claimedAt: string | null;
    revokedAt: string | null;
  } | null;
  code: {
    hint: string;
    label: string | null;
    maxRedemptions: number;
    redemptionCount: number;
    expiresAt: string;
    revokedAt: string | null;
    createdByEmail: string | null;
    redemptions: Array<{ redeemedAt: string; person: ActivityHistoryPerson }>;
  } | null;
  /** Every step of the same Airs, award or code, oldest first. */
  steps: Array<{
    /** The audit action, e.g. airs_report.approved. */
    action: string;
    occurredAt: string;
    actor: ActivityHistoryActor;
    reason: string | null;
  }>;
}

/** The two calls the History sub-tab makes; enterprise and project clients both offer them. */
export interface ActivityHistoryClient {
  listHistory(offset?: number): Promise<ActivityHistoryPage>;
  getHistoryItem(entryId: string): Promise<ActivityHistoryDetail>;
}
