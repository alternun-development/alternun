export interface EarnAirsCtaProps {
  /** Airs balance; `0` (once loaded) shows the empty state with this button as its only action. */
  balance?: number | null;
  isLoading?: boolean;
  isDark?: boolean;
}
