import React from 'react';
import { act, create } from 'react-test-renderer';
import { ClientPageSummary, pageOf } from '../ClientPager';

const palette = {
  background: '#000',
  surface: '#111',
  border: '#222',
  text: '#fff',
  muted: '#999',
  primary: '#0f0',
  primaryDeep: '#0a0',
  fill: '#070',
  mist: '#030',
};
const t = (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key);

describe('pageOf', () => {
  it('slices one page and keeps the page within the pages there are', () => {
    const items = Array.from({ length: 23 }, (_, index) => index);
    expect(pageOf(items, 1, 10)).toEqual({
      pageItems: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
      pageCount: 3,
      currentPage: 1,
    });
    expect(pageOf(items, 3, 10).pageItems).toEqual([20, 21, 22]);
    // A page past the end (e.g. after a search) shows the last one.
    expect(pageOf(items, 9, 10).currentPage).toBe(3);
    expect(pageOf([], 4, 10)).toEqual({ pageItems: [], pageCount: 1, currentPage: 1 });
  });
});

describe('ClientPageSummary', () => {
  it('says which clients are shown out of the total and changes the page size', () => {
    const onPageSize = jest.fn();
    let r;
    act(() => {
      r = create(
        <ClientPageSummary
          idPrefix='x'
          total={37}
          page={2}
          pageSize={10}
          onPageSize={onPageSize}
          palette={palette}
          t={t}
        />
      );
    });
    const range = r.root.findAll((node) => node.props.testID === 'x-page-range')[0];
    expect(range.props.children).toBe(
      'manage.clients.pager.range_other {"count":37,"from":11,"to":20}'
    );
    const fifty = r.root.findAll(
      (node) => node.props.testID === 'x-page-size-50' && typeof node.props.onPress === 'function'
    )[0];
    act(() => fifty.props.onPress());
    expect(onPageSize).toHaveBeenCalledWith(50);
    act(() => r.unmount());
  });

  it('shows nothing for an empty list', () => {
    let r;
    act(() => {
      r = create(
        <ClientPageSummary
          idPrefix='x'
          total={0}
          page={1}
          pageSize={10}
          onPageSize={jest.fn()}
          palette={palette}
          t={t}
        />
      );
    });
    expect(r.toJSON()).toBeNull();
    act(() => r.unmount());
  });
});
