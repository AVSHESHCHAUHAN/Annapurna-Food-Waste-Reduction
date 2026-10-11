import { useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import { useMarketplaceStore } from '../store/marketplaceStore';

/**
 * Same contract as `useInventory`: whichever screen asks for marketplace
 * data first is the one that loads it, so a deep link into a listing works
 * exactly as well as arriving through the Discover tab.
 */
export function useMarketplace() {
  const user = useAuthStore((s) => s.user);
  const listings = useMarketplaceStore((s) => s.listings);
  const claims = useMarketplaceStore((s) => s.claims);
  const loading = useMarketplaceStore((s) => s.loading);
  const refreshing = useMarketplaceStore((s) => s.refreshing);
  const error = useMarketplaceStore((s) => s.error);
  const location = useMarketplaceStore((s) => s.location);
  const loadedFor = useMarketplaceStore((s) => s.loadedFor);
  const load = useMarketplaceStore((s) => s.load);

  useEffect(() => {
    if (user && loadedFor !== user.id) load(user.id);
  }, [user, loadedFor, load]);

  const ready = !!user && loadedFor === user.id;

  return {
    listings,
    claims,
    location,
    /**
     * True while the first load is in flight, or before it has started.
     *
     * A failure ends the loading state even though `ready` stays false: the
     * store only records `loadedFor` on success, so without this the skeleton
     * would spin forever and the error state below it would never render.
     */
    loading: (loading || !ready) && !error,
    refreshing,
    error,
    ready,
    refresh: () => (user ? load(user.id, { refresh: true }) : Promise.resolve()),
  };
}
