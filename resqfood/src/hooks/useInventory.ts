import { useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import { useInventoryStore } from '../store/inventoryStore';
import { useSettingsStore } from '../store/settingsStore';

/**
 * Reads the signed-in user's inventory, loading it first if this is the
 * first screen to ask for it.
 *
 * Every screen that reads inventory goes through here rather than relying on
 * the home tab having run first. Deep links, a page reload and a push
 * notification all open a screen directly, and without this the screen would
 * render an empty list as though the kitchen really were empty.
 *
 * `ready` is the important part: it separates "loaded, and there is nothing"
 * from "not loaded yet", so a screen can show a skeleton instead of an empty
 * state that is not true yet.
 */
export function useInventory() {
  const user = useAuthStore((s) => s.user);
  const items = useInventoryStore((s) => s.items);
  const loading = useInventoryStore((s) => s.loading);
  const refreshing = useInventoryStore((s) => s.refreshing);
  const error = useInventoryStore((s) => s.error);
  const loadedFor = useInventoryStore((s) => s.loadedFor);
  const load = useInventoryStore((s) => s.load);

  // Subscribing to the lead time is what makes changing it in settings redraw
  // every freshness badge in the app: the date helpers read it as a module
  // default, so without this subscription nothing would re-render.
  const expiryLeadDays = useSettingsStore((s) => s.expiryLeadDays);

  useEffect(() => {
    if (user && loadedFor !== user.id) load(user.id);
  }, [user, loadedFor, load]);

  const ready = !!user && loadedFor === user.id;

  return {
    items,
    expiryLeadDays,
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
