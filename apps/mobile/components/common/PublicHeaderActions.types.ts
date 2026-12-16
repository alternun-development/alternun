export interface PublicHeaderActionsProps {
  isDark: boolean;
  /** Main pill: sign in / create account, or back to the Dashboard when signed in. */
  primaryLabel: string;
  onPrimary: () => void;
  /** "More settings" row in the settings menu; hidden when absent. */
  onOpenSettings?: () => void;
  /** Smaller pill for phones. */
  compact?: boolean;
  primaryTestID?: string;
}
