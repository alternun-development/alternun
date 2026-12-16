/** The most items a public list endpoint returns per page. */
export const PUBLIC_LIST_PAGE_SIZE = 50;
/** Safety stop: 1 000 items at 50 per page. */
const MAX_PAGES = 20;

/**
 * Every item of a paginated public list (`{ data, total }`), page by page, so search and counts
 * see the whole catalog. `url` already carries a query (`?locale=…`); `label` names the list in
 * errors. Without a `total`, a short page is the last one.
 */
export async function fetchAllPublicPages(
  url: string,
  label: string,
  signal?: AbortSignal
): Promise<unknown[]> {
  const items: unknown[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    // Pages depend on each other's totals, so they load one after another.
    // eslint-disable-next-line no-await-in-loop
    const response = await fetch(`${url}&perPage=${PUBLIC_LIST_PAGE_SIZE}&page=${page}`, {
      signal,
    });
    if (!response.ok) throw new Error(`${label} request failed with ${response.status}.`);
    // eslint-disable-next-line no-await-in-loop
    const payload: unknown = await response.json();
    const data =
      payload && typeof payload === 'object' ? (payload as { data?: unknown }).data : null;
    if (!Array.isArray(data)) throw new Error(`${label} response is invalid.`);
    items.push(...(data as unknown[]));
    const total = (payload as { total?: unknown }).total;
    const lastPage =
      data.length === 0 ||
      (typeof total === 'number' ? items.length >= total : data.length < PUBLIC_LIST_PAGE_SIZE);
    if (lastPage) break;
  }
  return items;
}
