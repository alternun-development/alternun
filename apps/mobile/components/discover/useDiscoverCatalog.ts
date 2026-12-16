import { useEffect, useState } from 'react';
import { loadMarketplaceProjects } from '../../app/explore';
import { loadMarketplaceEnterprises } from '../marketplace/MarketplaceEnterpriseDirectory';
import { enterpriseToDiscoverItem, interleave, projectToDiscoverItem } from './discoverCatalog';
import type { DiscoverCatalog } from './types';

/** Published projects and enterprises from the public API; no session needed. */
export function useDiscoverCatalog(locale: string): DiscoverCatalog {
  const [state, setState] = useState<Omit<DiscoverCatalog, 'retry'>>({
    items: [],
    status: 'loading',
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState((current) => ({ ...current, status: 'loading' }));
    void Promise.allSettled([
      loadMarketplaceProjects(locale, controller.signal),
      loadMarketplaceEnterprises(locale, controller.signal),
    ]).then(([projects, enterprises]) => {
      if (controller.signal.aborted) return;
      // One directory failing still shows the other.
      if (projects.status === 'rejected' && enterprises.status === 'rejected') {
        setState({ items: [], status: 'error' });
        return;
      }
      setState({
        items: interleave(
          projects.status === 'fulfilled' ? projects.value.map(projectToDiscoverItem) : [],
          enterprises.status === 'fulfilled'
            ? enterprises.value.map((enterprise) => enterpriseToDiscoverItem(enterprise, locale))
            : []
        ),
        status: 'ready',
      });
    });
    return () => controller.abort();
  }, [attempt, locale]);

  return { ...state, retry: () => setAttempt((value) => value + 1) };
}
