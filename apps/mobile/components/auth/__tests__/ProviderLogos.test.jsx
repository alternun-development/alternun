import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Path } from 'react-native-svg';
import { DiscordLogo, GoogleLogo } from '../ProviderLogos';

function render(element) {
  let tree;
  act(() => {
    tree = renderer.create(element);
  });
  return tree;
}

const fills = (tree) => tree.root.findAllByType(Path).map((node) => node.props.fill);

test('the Google logo uses the four Google brand colors', () => {
  const tree = render(<GoogleLogo />);
  expect(fills(tree)).toEqual(['#EA4335', '#4285F4', '#FBBC05', '#34A853']);
  act(() => tree.unmount());
});

test('the Discord logo uses Discord blurple and honors the size', () => {
  const tree = render(<DiscordLogo size={24} />);
  expect(fills(tree)).toEqual(['#5865F2']);
  expect(tree.root.findAllByProps({ accessibilityLabel: 'Discord' })[0].props.width).toBe(24);
  act(() => tree.unmount());
});
