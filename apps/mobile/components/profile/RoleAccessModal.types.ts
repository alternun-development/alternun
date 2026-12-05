import type { AdminAccessScope } from '../../utils/adminAccess';

export interface RoleAccessModalProps {
  visible: boolean;
  roles: readonly string[];
  /** Per-project and per-enterprise memberships behind the roles. */
  scopes: readonly AdminAccessScope[];
  colors: { accent: string; muted: string; text: string; card: string; border: string };
  onClose: () => void;
}
