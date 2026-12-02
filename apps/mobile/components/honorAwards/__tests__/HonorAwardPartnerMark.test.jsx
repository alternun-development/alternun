import React from 'react';
import renderer, { act } from 'react-test-renderer';
import ProgressiveImage from '../../common/ProgressiveImage';
import HonorAwardPartnerMark from '../HonorAwardPartnerMark';

const partner = {
  id: 'e1',
  slug: 'hotel-bosque',
  displayName: 'Hotel Bosque',
  description: null,
  logoUrl: 'https://cdn.example/hotel-logo.png',
  logoBlurhash: 'LEHV6nWB2yk8pyo0adR*.7kCMdnj',
  websiteUrl: null,
  countryCode: 'CO',
};

it("loads the ally's uploaded logo with its own blur-up preview", () => {
  let tree;
  act(() => {
    tree = renderer.create(<HonorAwardPartnerMark partner={partner} width={316} locale='es' />);
  });
  const logo = tree.root.findByType(ProgressiveImage);
  expect(logo.props).toMatchObject({
    accessibilityLabel: 'Hotel Bosque',
    source: { uri: 'https://cdn.example/hotel-logo.png' },
    blurhash: 'LEHV6nWB2yk8pyo0adR*.7kCMdnj',
    contentFit: 'contain',
    style: { width: 200, height: 58 },
  });
  act(() => tree.unmount());
});
