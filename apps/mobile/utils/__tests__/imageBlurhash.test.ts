/* eslint-disable @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await, @typescript-eslint/no-unsafe-return */
import { Image } from 'expo-image';
import { decode } from 'blurhash';
import {
  imageBlurhash,
  isBlurhash,
  nativeImageBlurhash,
  sampleSize,
  webImageBlurhash,
  type BlurhashWebEnvironment,
} from '../imageBlurhash';

/** A fake browser: a bitmap of the given size and a canvas that records what is drawn on it. */
function browser(width = 640, height = 480) {
  const drawn: string[] = [];
  const close = jest.fn();
  const context: {
    fillStyle: string;
    fillRect: jest.Mock;
    drawImage: jest.Mock;
    getImageData: jest.Mock;
  } = {
    fillStyle: '',
    fillRect: jest.fn(() => drawn.push(`fill ${context.fillStyle}`)),
    drawImage: jest.fn((_image: unknown, _x: number, _y: number, w: number, h: number) =>
      drawn.push(`draw ${w}x${h}`)
    ),
    // A left-to-right red-to-blue gradient.
    getImageData: jest.fn((_x: number, _y: number, w: number, h: number) => {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y += 1)
        for (let x = 0; x < w; x += 1) {
          const i = (y * w + x) * 4;
          data[i] = Math.round(255 * (1 - x / w));
          data[i + 2] = Math.round((255 * x) / w);
          data[i + 3] = 255;
        }
      return { data };
    }),
  };
  const canvas = { width: 0, height: 0, getContext: jest.fn(() => context) };
  const env = {
    document: { createElement: jest.fn(() => canvas) },
    createImageBitmap: jest.fn(async () => ({ width, height, close })),
  } as unknown as BlurhashWebEnvironment;
  return { env, canvas, context, drawn, close };
}

const file = { type: 'image/png', size: 10 } as Blob;

describe('sampleSize', () => {
  it('scales the longest side down to 32 pixels and keeps the shape', () => {
    expect(sampleSize(640, 480)).toEqual({ width: 32, height: 24 });
    expect(sampleSize(100, 4000)).toEqual({ width: 1, height: 32 });
    // Small images are not scaled up.
    expect(sampleSize(10, 20)).toEqual({ width: 10, height: 20 });
    expect(sampleSize(0, 0)).toEqual({ width: 1, height: 1 });
  });
});

describe('isBlurhash', () => {
  it('accepts 6 to 100 base83 characters only', () => {
    expect(isBlurhash('LEHV6nWB2yk8pyo0adR*.7kCMdnj')).toBe(true);
    expect(isBlurhash('L00')).toBe(false);
    expect(isBlurhash('LEHV6n WB2yk8')).toBe(false);
    expect(isBlurhash('x'.repeat(101))).toBe(false);
    expect(isBlurhash(null)).toBe(false);
  });
});

describe('webImageBlurhash', () => {
  it('draws the image small over white and encodes a blurhash that decodes back', async () => {
    const { env, canvas, drawn, close } = browser();
    const hash = await webImageBlurhash(file, env);
    expect(isBlurhash(hash)).toBe(true);
    expect(canvas).toMatchObject({ width: 32, height: 24 });
    expect(drawn).toEqual(['fill #ffffff', 'draw 32x24']);
    expect(close).toHaveBeenCalled();
    // The left of the decoded preview is red, the right is blue.
    const pixels = decode(hash!, 4, 1);
    expect(pixels[0]).toBeGreaterThan(pixels[2]);
    expect(pixels[14]).toBeGreaterThan(pixels[12]);
  });

  it('gives up without a canvas or an image decoder', async () => {
    const { env, canvas, close } = browser();
    canvas.getContext.mockReturnValue(null as never);
    expect(await webImageBlurhash(file, env)).toBeNull();
    expect(close).toHaveBeenCalled();
    expect(await webImageBlurhash(file, { document: env.document })).toBeNull();
    expect(await webImageBlurhash(file, {})).toBeNull();
  });
});

describe('nativeImageBlurhash', () => {
  afterEach(() => jest.restoreAllMocks());

  it('asks expo-image for the blurhash of the local file', async () => {
    const generate = jest
      .spyOn(Image, 'generateBlurhashAsync')
      .mockResolvedValue('LEHV6nWB2yk8pyo0adR*.7kCMdnj');
    expect(await nativeImageBlurhash({ uri: 'file:///photo.jpg' })).toBe(
      'LEHV6nWB2yk8pyo0adR*.7kCMdnj'
    );
    expect(generate).toHaveBeenCalledWith('file:///photo.jpg', [4, 3]);
    // Without a local URI there is nothing to read.
    expect(await nativeImageBlurhash({})).toBeNull();
  });
});

describe('imageBlurhash', () => {
  afterEach(() => jest.restoreAllMocks());

  it('never fails an upload: errors and invalid results give null', async () => {
    jest.spyOn(Image, 'generateBlurhashAsync').mockRejectedValueOnce(new Error('decode failed'));
    expect(await imageBlurhash({ ...file, uri: 'file:///a.jpg' } as never, 'ios')).toBeNull();
    jest.spyOn(Image, 'generateBlurhashAsync').mockResolvedValueOnce('bad');
    expect(await imageBlurhash({ ...file, uri: 'file:///a.jpg' } as never, 'android')).toBeNull();
    jest
      .spyOn(Image, 'generateBlurhashAsync')
      .mockResolvedValueOnce('LEHV6nWB2yk8pyo0adR*.7kCMdnj');
    expect(await imageBlurhash({ ...file, uri: 'file:///a.jpg' } as never, 'ios')).toBe(
      'LEHV6nWB2yk8pyo0adR*.7kCMdnj'
    );
  });

  it('uses the browser canvas on the web', async () => {
    const { env } = browser(20, 20);
    const original = {
      document: globalThis.document,
      createImageBitmap: globalThis.createImageBitmap,
    };
    Object.assign(globalThis, env);
    try {
      expect(isBlurhash(await imageBlurhash(file, 'web'))).toBe(true);
    } finally {
      Object.assign(globalThis, original);
    }
  });
});
