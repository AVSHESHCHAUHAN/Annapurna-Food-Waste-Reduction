import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/ui/Screen';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadFailed } from '../../components/ui/LoadFailed';
import { Skeleton } from '../../components/ui/Skeleton';
import { useNotifications } from '../../hooks/useNotifications';
import { useNotificationsStore } from '../../store/notificationsStore';
import { useSettingsStore } from '../../store/settingsStore';
import type { DerivedNotification } from '../../utils/notifications';

export default function NotificationsScreen() {
  const { colors, spacing, typography, radius } = useTheme();
  const { notifications, unreadCount, loading, error, retry } = useNotifications();
  const markRead = useNotificationsStore((s) => s.markRead);
  const markAllRead = useNotificationsStore((s) => s.markAllRead);
  const isRead = useNotificationsStore((s) => s.read);
  const prefs = useSettingsStore((s) => s.notifications);

  const allOff = !prefs.expiry && !prefs.marketplace && !prefs.donations;

  function open(notification: DerivedNotification) {
    markRead(notification.id);
    router.push(notification.href as never);
  }

  return (
    <Screen scroll>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingTop: spacing.lg,
          paddingBottom: spacing.lg,
        }}
      >
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{ width: 40, height: 40, justifyContent: 'center' }}
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[typography.h2, { color: colors.text }]}>Notifications</Text>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {/* A count beside "could not load" invites the reader to wonder
                which of the two is true. */}
            {error
              ? 'Could not load'
              : loading
                ? 'Checking…'
                : unreadCount > 0
                  ? `${unreadCount} unread`
                  : 'All caught up'}
          </Text>
        </View>
        {unreadCount > 0 && !error && !loading && (
          <Pressable
            onPress={() => markAllRead(notifications.map((n) => n.id))}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Mark all as read"
          >
            <Text style={[typography.caption, { color: colors.primary, fontWeight: '600' }]}>
              Mark all read
            </Text>
          </Pressable>
        )}
      </View>

      {loading ? (
        <View style={{ gap: spacing.md }}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={92} radius={radius.lg} />
          ))}
        </View>
      ) : error ? (
        <LoadFailed message={error} onRetry={retry} subject="your notifications" />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={allOff ? 'notifications-off-outline' : 'notifications-outline'}
          title={allOff ? 'Notifications are switched off' : 'Nothing to tell you'}
          message={
            allOff
              ? 'All three notification types are turned off in settings, so there is nothing to show here.'
              : 'No food is close to its date and no requests are waiting. This fills up on its own when something needs you.'
          }
          actionLabel={allOff ? 'Open settings' : undefined}
          onAction={allOff ? () => router.push('/settings') : undefined}
        />
      ) : (
        <View style={{ gap: spacing.md, paddingBottom: spacing['2xl'] }}>
          {notifications.map((n) => {
            const read = isRead.includes(n.id);
            const tone =
              n.tone === 'urgent'
                ? colors.danger
                : n.tone === 'warning'
                  ? colors.warning
                  : n.tone === 'good'
                    ? colors.success
                    : colors.textSecondary;

            return (
              <Pressable
                key={n.id}
                onPress={() => open(n)}
                accessibilityRole="button"
                accessibilityLabel={`${read ? '' : 'Unread. '}${n.title}. ${n.body}`}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  gap: spacing.md,
                  backgroundColor: colors.card,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  // The unread marker is a left edge plus a dot, never colour
                  // alone — a faint tint is not a signal everyone can see.
                  borderColor: read ? colors.border : tone,
                  padding: spacing.lg,
                  opacity: pressed ? 0.9 : 1,
                })}
              >
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: radius.md,
                    backgroundColor: colors.cardMuted,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name={n.icon} size={17} color={tone} />
                </View>

                <View style={{ flex: 1, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text
                      style={[
                        typography.bodyStrong,
                        { color: colors.text, flex: 1, fontWeight: read ? '500' : '700' },
                      ]}
                    >
                      {n.title}
                    </Text>
                    {!read && (
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tone }} />
                    )}
                  </View>
                  <Text style={[typography.caption, { color: colors.textSecondary, lineHeight: 19 }]}>
                    {n.body}
                  </Text>
                </View>
              </Pressable>
            );
          })}

          <Pressable
            onPress={() => router.push('/settings')}
            accessibilityRole="button"
            accessibilityLabel="Choose what you are told about, in settings"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              paddingVertical: spacing.md,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Ionicons name="options-outline" size={16} color={colors.textSecondary} />
            <Text style={[typography.caption, { color: colors.textSecondary, flex: 1 }]}>
              Choose what you are told about in settings
            </Text>
            <Ionicons name="chevron-forward" size={14} color={colors.textSecondary} />
          </Pressable>
        </View>
      )}
    </Screen>
  );
}
