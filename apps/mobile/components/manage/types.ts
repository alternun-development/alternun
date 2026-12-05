import type React from 'react';
import type { ActivityHistoryClient } from '../../utils/activityHistory.types';
import type { HonorAwardClient } from '../../utils/honorAwards';
import type { DetailPalette, Translate } from '../marketplace/types';
import type {
  ManageClient,
  ManageOverview,
  ManagedProject,
  ManageRole,
  TeamMember,
} from '../../utils/projectManage';
import type { ClientsClient, ProjectClient, ProofFile } from '../../utils/projectClients';
import type {
  EnterpriseClient,
  EnterpriseLocale,
  EnterpriseManageClient,
  EnterpriseManageOverview,
  ManagedEnterprise,
  ProductHonorAwardOption,
  ProductTextField,
} from '../../utils/enterpriseManage';

export type ManageTab = 'info' | 'images' | 'team' | 'clients' | 'comments' | 'report';

export interface ManageSectionProps {
  client: ManageClient;
  overview: ManageOverview;
  palette: DetailPalette;
  t: Translate;
  /** Called after a change the overview depends on (e.g. saved info). */
  onChanged: (message?: string) => void;
  /** The project as the server saved it, applied right away so nothing shows stale data. */
  onProjectSaved?: (project: ManagedProject) => void;
  /** App language of the person; the content form opens on it. */
  locale?: string;
}

export interface ProjectManageViewProps {
  client: ManageClient;
  palette: DetailPalette;
  t: Translate;
  onBack: () => void;
  /** Whether the browser file picker is available (web). */
  canPickFiles: boolean;
  /** Clients tab API; the tab shows only when given and the person can see clients. */
  clientsClient?: ClientsClient;
  /** App language of the person; the content form opens on it. */
  locale?: string;
}

export interface ManageImagesSectionProps extends ManageSectionProps {
  canPickFiles: boolean;
  /** Opens a file picker; defaults to the browser one. */
  pickFile?: () => Promise<(Blob & { type: string; size: number }) | null>;
}

/** Translatable fields of the project, for one language. */
export interface LocalizedInfoDraft {
  title: string;
  theme: string;
  location: string;
  description: string;
  ways: string;
}

export interface InfoDraft {
  /** One block per language the form offers; an empty non-default block is left untranslated. */
  content: Record<string, LocalizedInfoDraft>;
  alternateName: string;
  locationDetails: Record<'municipality' | 'department' | 'address' | 'coverage', string>;
  publicContact: Record<'web' | 'email' | 'phone' | 'whatsapp' | 'instagram' | 'facebook', string>;
}

/** What the team section needs; both the project and the enterprise clients provide it. */
export interface TeamClient {
  listTeam(): Promise<TeamMember[]>;
  addTeamMember(email: string, role: ManageRole): Promise<void>;
  revokeTeamMember(membershipId: string, reason: string): Promise<void>;
}

export interface ManageTeamSectionProps {
  client: TeamClient;
  overview: { roles: string[]; isGlobalAdmin: boolean };
  palette: DetailPalette;
  t: Translate;
}

export type EnterpriseManageTab =
  | 'info'
  | 'images'
  | 'products'
  | 'team'
  | 'clients'
  | 'honors'
  | 'report';

export interface ClientPageSummaryProps {
  idPrefix: string;
  total: number;
  page: number;
  pageSize: number;
  onPageSize: (size: number) => void;
  /** Catalog key of the "Showing 11–20 of 37" line, for lists of something other than clients. */
  rangeKey?: string;
  palette: DetailPalette;
  t: Translate;
}

export interface EnterpriseClientListProps {
  load: () => Promise<EnterpriseClient[]>;
  enterpriseName: string;
  palette: DetailPalette;
  t: Translate;
}

export interface ManageReportSectionProps {
  /** Whose report: an enterprise (with its sub-brands and owned projects) or a project. */
  kind: 'enterprise' | 'project';
  client: Pick<
    EnterpriseManageClient,
    'getReport' | 'sendReport' | 'listHistory' | 'getHistoryItem'
  > & {
    listTeam(): Promise<Array<{ status: string; memberEmail?: string | null }>>;
  };
  palette: DetailPalette;
  t: Translate;
}

export interface ManageHistorySectionProps {
  /** Whose history: an enterprise (with its sub-brands and owned projects) or a project. */
  kind: 'enterprise' | 'project';
  client: Pick<ActivityHistoryClient, 'listHistory' | 'getHistoryItem'>;
  palette: DetailPalette;
  t: Translate;
}

export interface ManageHistoryDetailProps {
  entryId: string;
  client: Pick<ActivityHistoryClient, 'getHistoryItem'>;
  onBack: () => void;
  palette: DetailPalette;
  t: Translate;
}

export interface EnterpriseSectionProps {
  client: EnterpriseManageClient;
  overview: EnterpriseManageOverview;
  palette: DetailPalette;
  t: Translate;
  onChanged: (message?: string) => void;
  /** The enterprise as the server saved it, applied right away so nothing shows stale data. */
  onEnterpriseSaved?: (enterprise: ManagedEnterprise) => void;
}

export interface EnterpriseImagesSectionProps extends EnterpriseSectionProps {
  canPickFiles: boolean;
  pickFile?: () => Promise<(Blob & { type: string; size: number }) | null>;
}

export interface EnterpriseLocaleTabsProps {
  selected: EnterpriseLocale;
  onSelect: (locale: EnterpriseLocale) => void;
  palette: DetailPalette;
  t: Translate;
  /** Prefix of each tab's testID; the locale is appended. */
  testID: string;
}

export interface EnterpriseManageViewProps {
  client: EnterpriseManageClient;
  palette: DetailPalette;
  t: Translate;
  onBack: () => void;
  canPickFiles: boolean;
  clientsClient?: ClientsClient;
  /** Honor awards of the enterprise, claimed from the "honors" tab. */
  honorAwardsClient?: HonorAwardClient;
}

export interface ManageClientsSectionProps {
  client: ClientsClient;
  can: { editClients?: boolean; assignAirs?: boolean };
  palette: DetailPalette;
  t: Translate;
  canPickFiles: boolean;
  /** Opens a file picker for the supporting file; defaults to the browser one. */
  pickFile?: () => Promise<ProofFile | null>;
  /** Local URL to show a downloaded supporting file (blob: on web, data: on native). */
  toLocalUrl?: (file: Blob) => Promise<string>;
  /** Enterprise view: shows each client's project and asks for it when adding. */
  multiProject?: boolean;
  /** Shows a toast for a finished action (success or error). */
  onToast?: (toast: { type: 'success' | 'error'; title: string; message?: string }) => void;
}

export type ClientFilter = 'all' | 'member' | 'invitation' | 'cancelled' | 'withAirs';

export interface ProofViewerState {
  status: 'loading' | 'ready' | 'error';
  /** Local URL of the file, only while it is shown. */
  uri?: string;
  type?: string;
}

export interface ProofViewerProps {
  viewer: ProofViewerState | null;
  palette: DetailPalette;
  t: Translate;
  onClose: () => void;
}

export interface ClientListItemProps {
  item: ProjectClient;
  palette: DetailPalette;
  t: Translate;
  /** The client's project, shown in the enterprise view. */
  projectTitle?: string;
  canEdit: boolean;
  canAssign: boolean;
  /** Action running in the section ('remove-<id>', 'proof-<id>', ...). */
  busyAction: string | null;
  /** Form to assign Airs to this client, shown in the row while open. */
  assignForm?: React.ReactNode;
  /** Opens or closes the row's form to assign Airs. */
  onAssign: () => void;
  onReinvite: () => void;
  onRemove: () => void;
  onShowProof: (reportId: string) => void;
  /** Sends a pending step again (invitation with Airs, or a reminder to admins). */
  onResendReport: (reportId: string) => void;
  onResendInvitation: () => void;
}

export interface ClientDraft {
  email: string;
  name: string;
  assign: boolean;
  amount: string;
  concept: string;
  documentNumber: string;
}

export interface ProductDraft {
  name: string;
  description: string;
  airsMin: string;
  airsMax: string;
  airsNote: string;
  /** Honor award the desk gives with the product (each night gives its Airs); '' for none. */
  honorRecipeId: string;
  /** English text; a blank field shows the Spanish one. */
  en: Record<ProductTextField, string>;
}

export interface ProductRowProps {
  initial: ProductDraft;
  /** Language whose text the row edits; Airs are the same in every language. */
  locale: EnterpriseLocale;
  palette: DetailPalette;
  t: Translate;
  busy: boolean;
  submitLabel: string;
  onSubmit: (draft: ProductDraft) => Promise<boolean>;
  onDelete?: () => void;
  testID: string;
  /** Honor awards of the enterprise's group the product can give at the desk. */
  honorOptions: ProductHonorAwardOption[];
}
