import type { Enterprise, Project } from '../../marketplace/api';

export type EnterpriseListData = {
  enterprises: Enterprise[];
  projects: Project[];
};

export type EnterpriseCreateFormProps = {
  /** Existing enterprises, to choose the main enterprise of a new sub-brand. */
  enterprises: readonly Enterprise[];
  onCancel: () => void;
  onCreated: (enterprise: Enterprise) => void;
};
