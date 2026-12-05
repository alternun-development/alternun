import type { Enterprise } from '../../marketplace/api';
import type { HonorDesk } from '../../marketplace/honor-desk';

export type HonorDeskEnterprisesState =
  | { kind: 'loading' }
  | { kind: 'success'; data: Enterprise[] }
  | { kind: 'error'; error: unknown };

export type HonorDeskState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'success'; data: HonorDesk }
  | { kind: 'error'; error: unknown };
