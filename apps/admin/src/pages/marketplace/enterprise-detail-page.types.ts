import type { Enterprise, Project } from '../../marketplace/api';

export type EnterpriseDetail = {
  enterprise: Enterprise;
  /** Every enterprise the viewer sees, to choose the main enterprise of a sub-brand. */
  enterprises: Enterprise[];
  projects: Project[];
};
