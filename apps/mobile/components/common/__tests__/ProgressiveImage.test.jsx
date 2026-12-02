import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Image } from 'expo-image';
import ProgressiveImage from '../ProgressiveImage';

const URL = 'https://cdn.example/cover.jpg';

function render(props) {
  let tree;
  act(() => {
    tree = renderer.create(
      <ProgressiveImage
        source={{ uri: URL }}
        accessibilityLabel='Portada'
        testID='cover'
        style={{ width: 120, height: 80, borderRadius: 12 }}
        {...props}
      />
    );
  });
  return tree.root.findByType(Image).props;
}

describe('ProgressiveImage', () => {
  it("shows the image's own blurhash until it loads, then cross-dissolves", () => {
    const image = render({ blurhash: 'LEHV6nWB2yk8pyo0adR*.7kCMdnj', contentFit: 'contain' });
    expect(image.placeholder).toEqual({ blurhash: 'LEHV6nWB2yk8pyo0adR*.7kCMdnj' });
    expect(image.placeholderContentFit).toBe('cover');
    expect(image.transition).toEqual({
      duration: 300,
      effect: 'cross-dissolve',
      timing: 'ease-in-out',
    });
    expect(image.cachePolicy).toBe('memory-disk');
    expect(image.contentFit).toBe('contain');
    // Size, label and test id reach the image as given.
    expect(image.source).toEqual({ uri: URL });
    expect(image.accessibilityLabel).toBe('Portada');
    expect(image.testID).toBe('cover');
    expect(image.style).toEqual([
      { overflow: 'hidden' },
      { width: 120, height: 80, borderRadius: 12 },
    ]);
  });

  it('falls back to the given placeholder, then to the neutral one', () => {
    expect(
      render({ blurhash: null, placeholder: { blurhash: 'L6PZfSi_.AyE' } }).placeholder
    ).toEqual({ blurhash: 'L6PZfSi_.AyE' });
    const plain = render({ transitionDuration: 0 });
    expect(plain.placeholder).toEqual({ blurhash: 'L00000fQfQfQfQfQfQfQfQfQfQfQ' });
    expect(plain.contentFit).toBe('cover');
    expect(plain.transition.duration).toBe(0);
  });
});
