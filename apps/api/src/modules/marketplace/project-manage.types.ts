import type { EnterpriseRecord, ProjectRecord } from './marketplace.types';

/** What the signed-in Airs user can do on the in-app "Manage project" view. */
export interface ProjectManageCapabilities {
  editContent: boolean;
  /** Location, contact and alternate name; content-only roles cannot change them. */
  editProfile: boolean;
  media: boolean;
  team: boolean;
  comments: boolean;
  /** See the Clients tab; editClients adds, invites and removes; assignAirs assigns Airs. */
  clients: boolean;
  editClients: boolean;
  assignAirs: boolean;
  /** Reads and emails the project's activity report. */
  report: boolean;
}

export interface ProjectManageOverview {
  project: ProjectRecord;
  roles: string[];
  isGlobalAdmin: boolean;
  can: ProjectManageCapabilities;
}

export type CommentAction = 'approve' | 'reject' | 'hide' | 'restore';

export interface EnterpriseManageCapabilities {
  editInfo: boolean;
  images: boolean;
  products: boolean;
  team: boolean;
  clients: boolean;
  editClients: boolean;
  assignAirs: boolean;
  /** Reads and emails the enterprise's activity report. */
  report: boolean;
}

export interface EnterpriseManageOverview {
  enterprise: EnterpriseRecord;
  roles: string[];
  isGlobalAdmin: boolean;
  can: EnterpriseManageCapabilities;
}
