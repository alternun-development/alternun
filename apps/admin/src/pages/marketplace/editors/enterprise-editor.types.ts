import type { AdminRole } from '../../../auth/oidc-client';
import type { Enterprise } from '../../../marketplace/api';

export type EnterpriseDraft = {
  displayName: string;
  slug: string;
  legalName: string;
  countryCode: string;
  websiteUrl: string;
  /** Main enterprise id of a sub-brand; empty for a main enterprise. */
  parentEnterpriseId: string;
};

export type EnterprisePatch = Partial<
  Pick<Enterprise, 'displayName' | 'legalName' | 'countryCode' | 'websiteUrl'> & {
    /** An empty string makes the enterprise a main enterprise again. */
    parentEnterpriseId: string;
  }
>;

export type EnterpriseEditorProps = {
  enterprise: Enterprise;
  /** Every enterprise the viewer sees, to choose the main enterprise of a sub-brand. */
  enterprises: readonly Enterprise[];
  roles: readonly AdminRole[];
  onSaved: (enterprise: Enterprise) => void;
};

export type ParentEnterpriseSelectProps = {
  enterprises: readonly Enterprise[];
  /** The enterprise being edited; undefined while creating one. */
  enterpriseId?: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
};
