import type { ImageProps } from 'expo-image';

export interface ProgressiveImageProps extends Omit<ImageProps, 'transition'> {
  /**
   * Blurhash of this very image (saved with it on upload), shown blurred until the full image
   * loads. Without one, `placeholder` or a neutral placeholder is shown instead.
   */
  blurhash?: string | null;
  /**
   * Override the default transition duration (ms). Set to 0 to disable the fade.
   * Default: 300.
   */
  transitionDuration?: number;
}
