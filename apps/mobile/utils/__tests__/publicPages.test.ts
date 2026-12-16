/* eslint-disable @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-return */
import { fetchAllPublicPages, PUBLIC_LIST_PAGE_SIZE } from '../publicPages';

function reply(body: unknown, ok = true, status = 200): Response {
  return { ok, status, json: () => Promise.resolve(body) } as Response;
}
const items = (from: number, count: number): number[] =>
  Array.from({ length: count }, (_, index) => from + index);

describe('fetchAllPublicPages', () => {
  afterEach(() => jest.restoreAllMocks());

  it('follows the pages until the total is reached', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(reply({ data: items(0, PUBLIC_LIST_PAGE_SIZE), total: 120 }))
      .mockResolvedValueOnce(reply({ data: items(50, PUBLIC_LIST_PAGE_SIZE), total: 120 }))
      .mockResolvedValueOnce(reply({ data: items(100, 20), total: 120 }));

    const all = await fetchAllPublicPages('https://api.example/v1/projects?locale=es', 'Projects');

    expect(all).toEqual(items(0, 120));
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://api.example/v1/projects?locale=es&perPage=50&page=1',
      'https://api.example/v1/projects?locale=es&perPage=50&page=2',
      'https://api.example/v1/projects?locale=es&perPage=50&page=3',
    ]);
  });

  it('stops at a short page when the API sends no total, and at an empty page', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(reply({ data: items(0, 3) }));
    await expect(fetchAllPublicPages('https://api.example/x?a=1', 'X')).resolves.toEqual([0, 1, 2]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockReset();
    fetchMock
      .mockResolvedValueOnce(reply({ data: items(0, PUBLIC_LIST_PAGE_SIZE), total: 999 }))
      .mockResolvedValueOnce(reply({ data: [], total: 999 }));
    await expect(fetchAllPublicPages('https://api.example/x?a=1', 'X')).resolves.toHaveLength(
      PUBLIC_LIST_PAGE_SIZE
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('names the list in request and response errors', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(reply({}, false, 503));
    await expect(fetchAllPublicPages('https://api.example/x?a=1', 'Projects')).rejects.toThrow(
      'Projects request failed with 503.'
    );

    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(reply(null));
    await expect(fetchAllPublicPages('https://api.example/x?a=1', 'Projects')).rejects.toThrow(
      'Projects response is invalid.'
    );
  });
});
