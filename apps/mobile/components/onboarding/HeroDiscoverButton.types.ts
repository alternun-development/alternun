export interface HeroDiscoverButtonProps {
  label: string;
  onPress: () => void;
  isDark: boolean;
  /** Height of the collapsed circle; the pill grows sideways from it. */
  size: number;
  fontSize: number;
}
