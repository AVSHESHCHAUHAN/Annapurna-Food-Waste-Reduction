import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, Alert, Platform } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen } from '../../components/ui/Screen';
import { Skeleton } from '../../components/ui/Skeleton';
import { Banner } from '../../components/ui/Banner';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuthStore } from '../../store/authStore';
import { useInventoryStore } from '../../store/inventoryStore';
import { useInventory } from '../../hooks/useInventory';
import { useMarketplaceStore } from '../../store/marketplaceStore';
import { useNotifications } from '../../hooks/useNotifications';
import { totals } from '../../utils/analytics';
import { ENV } from '../../config/env';

const ACCOUNT_LABEL: Record<string, string> = {
  consumer: 'Personal account',
  business: 'Business account',
  ngo: 'NGO account',
};

export default function ProfileTab() {
  const { colors, spacing, typography, radius } = useTheme();
  const { user, logout } = useAuthStore();
  const { loading, error } = useInventory();
  const events = useInventoryStore((s) => s.events);
  const resetInventory = useInventoryStore((s) => s.reset);
  const resetMarketplace = useMarketplaceStore((s) => s.reset);
  const { unreadCount } = useNotifications();
  const [signingOut, setSigningOut] = useState(false);

  const figures = useMemo(() => totals(events), [events]);

  if (!user) return null;

  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  async function doLogout() {
    setSigningOut(true);
    // Clear the loaded data too, so the next account that signs in on this
    // device never sees the previous one's food or requests.
    resetInventory();
    resetMarketplace();
    await logout();
    router.replace('/auth/login');
  }

  function confirmLogout() {
    // Alert.alert has no web implementation, so fall back to confirm().
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Sign out of Annapurna?')) doLogout();
      return;
    }
    Alert.alert('Sign out', 'Sign out of Annapurna?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: doLogout },
    ]);
  }

  /**
   * Every row here goes to a screen that exists. A menu of things that are
   * "coming soon" teaches people not to tap the menu.
   */
  const MENU: {
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    description: string;
    href: string;
    badge?: number;
  }[] = [
    {
      icon: 'stats-chart-outline',
      label: 'Your impact',
      description: 'Saved versus wasted, and where it goes',
      href: '/impact',
    },
    {
      icon: 'receipt-outline',
      label: 'Requests',
      description: 'What you asked for, and what was asked of you',
      href: '/orders',
    },
    {
      icon: 'notifications-outline',
      label: 'Notifications',
      description: 'Expiry alerts and marketplace activity',
      href: '/notifications',
      badge: unreadCount,
    },
    {
      icon: 'basket-outline',
      label: 'My inventory',
      description: 'Everything you are tracking',
      href: '/(tabs)/food',
    },
    {
      icon: 'options-outline',
      label: 'Settings',
      description: 'Alerts, search distance, appearance',
      href: '/settings',
    },
    {
      icon: 'shield-checkmark-outline',
      label: 'Privacy & data',
      description: 'What this app holds, and what it does not',
      href: '/settings/privacy',
    },
  ];

  return (
    <Screen scroll>
      <Text style={[typography.h1, { color: colors.text, paddingTop: spacing.xl }]}>Profile</Text>

      {error && (
        <View style={{ marginTop: spacing.lg }}>
          <Banner tone="error" message={error} />
        </View>
      )}

      {/* Identity */}
      <Pressable
        onPress={() => router.push('/profile/edit')}
        accessibilityRole="button"
        accessibilityLabel="Edit profile"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.lg,
          backgroundColor: colors.card,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          padding: spacing.lg,
          marginTop: spacing.xl,
          opacity: pressed ? 0.9 : 1,
        })}
      >
        <View
          style={{
            width: 58,
            height: 58,
            borderRadius: 29,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: 21, fontWeight: '700', color: colors.textOnPrimary }}>
            {initials}
          </Text>
        </View>

        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[typography.h3, { color: colors.text }]} numberOfLines={1}>
            {user.businessName || user.name}
          </Text>
          <Text style={[typography.caption, { color: colors.textSecondary }]} numberOfLines={1}>
            {user.email}
          </Text>
          {user.phone && (
            <Text style={[typography.caption, { color: colors.textSecondary }]} numberOfLines={1}>
              {user.phone}
            </Text>
          )}
        </View>

        <Ionicons name="create-outline" size={19} color={colors.textSecondary} />
      </Pressable>

      <View
        style={{
          alignSelf: 'flex-start',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          backgroundColor: colors.primarySoft,
          borderRadius: radius.pill,
          paddingVertical: 6,
          paddingHorizontal: 12,
          marginTop: spacing.md,
        }}
      >
        <Ionicons name="checkmark-circle" size={13} color={colors.primaryDark} />
        <Text style={[typography.caption, { color: colors.primaryDark, fontWeight: '600' }]}>
          {ACCOUNT_LABEL[user.accountType] ?? 'Account'}
        </Text>
      </View>

      {/* Headline figures, from the food log */}
      <Pressable
        onPress={() => router.push('/impact')}
        accessibilityRole="button"
        accessibilityLabel="Open your impact"
        style={({ pressed }) => ({ marginTop: spacing.xl, opacity: pressed ? 0.9 : 1 })}
      >
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          {[
            {
              label: 'Items used',
              value: figures.saved === 0 ? '—' : String(figures.saved),
            },
            {
              label: 'Thrown away',
              value: figures.wasted === 0 ? '—' : String(figures.wasted),
            },
            {
              label: 'Got through',
              value: figures.rescueRate === null ? '—' : `${Math.round(figures.rescueRate * 100)}%`,
            },
          ].map((stat) => (
            <View
              key={stat.label}
              style={{
                flex: 1,
                backgroundColor: colors.card,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                paddingVertical: spacing.lg,
                alignItems: 'center',
                gap: 3,
              }}
            >
              {/* "—" also means "no history", so it must not stand in for
                  "not loaded yet" as well. */}
              {loading ? (
                <Skeleton width={26} height={20} />
              ) : (
                <Text style={[typography.h3, { color: colors.text }]}>{stat.value}</Text>
              )}
              <Text style={[typography.tiny, { color: colors.textSecondary, textAlign: 'center' }]}>
                {stat.label}
              </Text>
            </View>
          ))}
        </View>
      </Pressable>
      <Text style={[typography.caption, { color: colors.textSecondary, marginTop: spacing.sm }]}>
        From what you marked used or logged as thrown away — no invented numbers.
      </Text>

      {/* Menu */}
      <View
        style={{
          backgroundColor: colors.card,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          marginTop: spacing['2xl'],
          overflow: 'hidden',
        }}
      >
        {MENU.map((row, i) => (
          <Pressable
            key={row.label}
            onPress={() => router.push(row.href as never)}
            accessibilityRole="button"
            accessibilityLabel={
              row.badge ? `${row.label}, ${row.badge} unread` : `${row.label}. ${row.description}`
            }
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              paddingVertical: spacing.lg,
              paddingHorizontal: spacing.lg,
              borderTopWidth: i === 0 ? 0 : 1,
              borderTopColor: colors.border,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Ionicons name={row.icon} size={20} color={colors.textSecondary} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.body, { color: colors.text }]}>{row.label}</Text>
              <Text style={[typography.tiny, { color: colors.textSecondary }]} numberOfLines={1}>
                {row.description}
              </Text>
            </View>
            {row.badge ? (
              <View
                style={{
                  minWidth: 20,
                  height: 20,
                  paddingHorizontal: 6,
                  borderRadius: 10,
                  backgroundColor: colors.badge,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: colors.textOnBadge }}>
                  {row.badge}
                </Text>
              </View>
            ) : null}
            <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
          </Pressable>
        ))}
      </View>

      {/* Sign out */}
      <Pressable
        onPress={confirmLogout}
        disabled={signingOut}
        accessibilityRole="button"
        accessibilityLabel="Sign out"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          height: 52,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.danger,
          marginTop: spacing['2xl'],
          opacity: pressed || signingOut ? 0.65 : 1,
        })}
      >
        <Ionicons name="log-out-outline" size={19} color={colors.danger} />
        <Text style={[typography.bodyStrong, { color: colors.danger }]}>
          {signingOut ? 'Signing out…' : 'Sign out'}
        </Text>
      </Pressable>

      <Text
        style={[
          typography.tiny,
          { color: colors.textSecondary, textAlign: 'center', marginTop: spacing.xl, marginBottom: spacing.xl },
        ]}
      >
        Annapurna{ENV.DEMO_MODE ? ' · demo mode' : ''}
      </Text>
    </Screen>
  );
}
