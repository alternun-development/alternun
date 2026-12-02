import { Platform } from 'react-native';
import { Image } from 'expo-image';
import { encode } from 'blurhash';

/**
 * Blurhash of an image picked for upload: a short text the app turns into a blurred preview of
 * that image while the full one loads. It is computed on the device, from a tiny copy of the
 * image, and saved with it.
 */

/** Longest side, in pixels, of the copy the blurhash is computed from: plenty for a blur. */
export const BLURHASH_SAMPLE_SIZE = 32;
/** Components across and down: 4×3 keeps the text short (about 28 characters). */
const COMPONENTS: [number, number] = [4, 3];
/** The API's rule: 6 to 100 characters of the base83 alphabet. */
const BLURHASH_PATTERN = /^[0-9A-Za-z#$%*+,\-.:;=?@[\]^_{|}~]{6,100}$/;

export function isBlurhash(value: unknown): value is string {
  return typeof value === 'string' && BLURHASH_PATTERN.test(value);
}

/** The image scaled down, keeping its shape, so its longest side is at most `max` pixels. */
export function sampleSize(
  width: number,
  height: number,
  max: number = BLURHASH_SAMPLE_SIZE
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height, 1));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** What the web encoder uses from the browser; tests pass their own. */
export interface BlurhashWebEnvironment {
  document?: Pick<Document, 'createElement'>;
  createImageBitmap?: (image: Blob) => Promise<ImageBitmap>;
}

/**
 * Web: draws the image small on a canvas and encodes its pixels. The canvas starts white, since a
 * blurhash has no transparency (a transparent logo would otherwise blur to black).
 */
export async function webImageBlurhash(
  file: Blob,
  env: BlurhashWebEnvironment = globalThis
): Promise<string | null> {
  if (!env.document || typeof env.createImageBitmap !== 'function') return null;
  const bitmap = await env.createImageBitmap(file);
  try {
    const { width, height } = sampleSize(bitmap.width, bitmap.height);
    const canvas = env.document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    const { data } = context.getImageData(0, 0, width, height);
    return encode(data, width, height, ...COMPONENTS);
  } finally {
    bitmap.close?.();
  }
}

/** Native: expo-image computes it from the file's local URI, when this version of it can. */
export async function nativeImageBlurhash(file: { uri?: string }): Promise<string | null> {
  const generate = (Image as Partial<Pick<typeof Image, 'generateBlurhashAsync'>>)
    .generateBlurhashAsync;
  if (!file.uri || typeof generate !== 'function') return null;
  return generate.call(Image, file.uri, COMPONENTS);
}

/**
 * Blurhash of an image picked for upload, or null when it cannot be computed. It never throws, so
 * an upload never waits on a failure here: the image is saved without one.
 */
export async function imageBlurhash(
  file: Blob & { uri?: string },
  platform: string = Platform.OS
): Promise<string | null> {
  try {
    const hash =
      platform === 'web' ? await webImageBlurhash(file) : await nativeImageBlurhash(file);
    return isBlurhash(hash) ? hash : null;
  } catch {
    return null;
  }
}
