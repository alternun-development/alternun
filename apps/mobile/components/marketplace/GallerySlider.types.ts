import type { EnterpriseGalleryImage } from './types';

export interface GallerySliderColors {
  /** Active dot and focus color. */
  accent: string;
  /** Inactive dots. */
  muted: string;
}

export interface GallerySliderProps {
  images: readonly EnterpriseGalleryImage[];
  /** Alt text for a photo without its own. */
  fallbackAlt: string;
  colors: GallerySliderColors;
  /**
   * Off when the person turned animations off: no zoom on the photo in focus, and the photos only
   * pass on their own once the person presses play.
   */
  animated?: boolean;
  /**
   * Accessible labels: previous and next arrows, "photo {{index}} of {{total}}", and the button
   * that pauses or plays the photos passing on their own.
   */
  labels: {
    previous: string;
    next: string;
    photo: (index: number, total: number) => string;
    pause: string;
    play: string;
  };
}
