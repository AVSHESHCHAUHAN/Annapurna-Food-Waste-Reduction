import { useEffect, useMemo } from 'react';
import { useAuthStore } from '../store/authStore';
import { useSettingsStore } from '../store/settingsStore';
import { useNotificationsStore } from '../store/notificationsStore';
import { useInventory } from './useInventory';
import { useMarketplace } from './useMarketplace';
import { buildNotifications, type DerivedNotification } from '../utils/notifications';

/**
 * The notification list, worked out from whatever the app currently knows.
 *
 * It depends on both the inventory and the marketplace, so calling it also
 * loads them — which is what makes the bell badge correct on the home screen
 * without that screen having to know where notifications come from.
 */
export function useNotifications() {
  const user = useAuthStore((s) => s.user);
  const inventory = useInventory();
  const marketplace = useMarketplace();
  const { items, expiryLeadDays } = inventory;
  const { claims, listings, location } = marketplace;
  const prefs = useSettingsStore((s) => s.notifications);
  const radiusKm = useSettingsStore((s) => s.searchRadiusKm);

  const read = useNotificationsStore((s) => s.read);
  const hydrated = useNotificationsStore((s) => s.hydrated);
  const load = useNotificationsStore((s) => s.load);

  useEffect(() => {
    if (!hydrated) load();
  }, [hydrated, load]);

  const notifications = useMemo<DerivedNotification[]>(() => {
    if (!user) return [];
    return buildNotifications({ user, items, claims, listings, location, radiusKm, prefs });
    // `expiryLeadDays` is not read directly here — it is applied inside
    // `freshnessOf` — but it changes the result, so it belongs in the deps.
  }, [user, items, claims, listings, location, radiusKm, prefs, expiryLeadDays]);

  const unread = useMemo(
    () => notifications.filter((n) => !read.includes(n.id)),
    [notifications, read]
  );

  return {
    notifications,
    unread,
    unreadCount: unread.length,
    // Notifications are derived from both sources, so they are only
    // trustworthy once both have loaded. Without this the screen renders
    // "Nothing to tell you" before it has looked.
    loading: inventory.loading || marketplace.loading,
    error: inventory.error ?? marketplace.error,
    retry: () => {
      void inventory.refresh();
      void marketplace.refresh();
    },
  };
}
