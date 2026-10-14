import React, { useMemo } from 'react';
import { View, Text, Pressable, ScrollView, RefreshControl } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuthStore } from '../../store/authStore';
import { useMarketplace } from '../../hooks/useMarketplace';
import { useNotifications } from '../../hooks/useNotifications';
import {
  isAvailable,
  incomingRequests,
  marketplaceImpact,
} from '../../store/marketplaceStore';
import { Skeleton } from '../../components/ui/Skeleton';
import { Banner } from '../../components/ui/Banner';
import { EmptyState } from '../../components/ui/EmptyState';
import { CATEGORIES } from '../../constants/categories';
import { collectionWindow, greetingFor, windowClosed } from '../../utils/dates';
import { quantityLabel } from '../../utils/units';

/**
 * Home for a business.
 *
 * A restaurant's day is not a fridge inventory — it is "what did I put up,
 * who wants it, and is anything about to expire unclaimed". So this screen
 * leads with the one thing that loses money if ignored: a collection window
 * closing on food nobody has claimed.
 */
export function BusinessHome() {
  const { colors, spacing, typography, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const { listings, claims, loading, refreshing, error, refresh } = useMarketplace();
  const { unreadCount } = useNotifications();

  const mine = useMemo(
    () => listings.filter((l) => l.ownerId === user?.id),
    [listings, user]
  );
  const live = useMemo(() => mine.filter(isAvailable), [mine]);
  const incoming = useMemo(() => (user ? incomingRequests(claims, user.id) : []), [claims, user]);
  const pending = useMemo(() => incoming.filter((c) => c.status === 'pending'), [incoming]);
  const impact = useMemo(() => (user ? marketplaceImpact(claims, user.id) : null), [claims, user]);

  /** Live, unclaimed, and closing within the hour — the money about to be lost. */
  const closingSoon = useMemo(
    () =>
      live
        .filter((l) => {
          const mins = (new Date(l.availableUntil).getTime() - Date.now()) / 60_000;
          return mins > 0 && mins <= 90;
        })
        .sort((a, b) => a.availableUntil.localeCompare(b.availableUntil)),
    [live]
  );

  const firstName = (user?.businessName || user?.name || '').split(' ')[0];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.lg,
        paddingHorizontal: spacing['2xl'],
        paddingBottom: spacing['4xl'],
        gap: spacing.xl,
      }}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />
      }
    >
      {/* Greeting */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.h1, { color: colors.text }]} numberOfLines={2}>
            {greetingFor()}
            {firstName ? `, ${firstName}` : ''}
          </Text>
          <Text style={[typography.body, { color: colors.textSecondary, marginTop: 2 }]}>
            Move today's surplus before it closes.
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Pressable
            onPress={() => router.push('/notifications')}
            accessibilityRole="button"
            accessibilityLabel={
              unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'
            }
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Ionicons name="notifications-outline" size={23} color={colors.text} />
            {unreadCount > 0 && (
              <View
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 6,
                  minWidth: 17,
                  height: 17,
                  paddingHorizontal: 4,
                  borderRadius: 9,
                  backgroundColor: colors.badge,
                  borderWidth: 2,
                  borderColor: colors.background,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontSize: 9, fontWeight: '700', color: colors.textOnBadge }}>
                  {unreadCount > 9 ? '9+' : unreadCount}
                </Text>
              </View>
            )}
          </Pressable>

          <Pressable
            onPress={() => router.push('/(tabs)/profile')}
            accessibilityRole="button"
            accessibilityLabel="Open profile"
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.textOnPrimary }}>
              {firstName.slice(0, 1).toUpperCase() || '?'}
            </Text>
          </Pressable>
        </View>
      </View>

      {error && <Banner tone="error" message={error} />}

      {/* Requests waiting — the thing that costs a business a customer */}
      {loading ? (
        <Skeleton height={104} radius={radius.lg} />
      ) : pending.length > 0 ? (
        <Pressable
          onPress={() => router.push('/(tabs)/requests')}
          accessibilityRole="button"
          accessibilityLabel={`${pending.length} requests waiting for you to confirm`}
          style={({ pressed }) => ({
            backgroundColor: colors.card,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: colors.primary,
            overflow: 'hidden',
            opacity: pressed ? 0.9 : 1,
          })}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              backgroundColor: colors.primarySoft,
              paddingVertical: spacing.md,
              paddingHorizontal: spacing.lg,
            }}
          >
            <Ionicons name="hand-left" size={17} color={colors.primaryDark} />
            <Text style={[typography.bodyStrong, { color: colors.primaryDark, flex: 1 }]}>
              {pending.length} {pending.length === 1 ? 'request needs' : 'requests need'} confirming
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.primaryDark} />
          </View>

          <View style={{ padding: spacing.lg, gap: spacing.md }}>
            {pending.slice(0, 3).map((claim) => (
              <View key={claim.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Text style={[typography.body, { color: colors.text, flex: 1 }]} numberOfLines={1}>
                  {claim.claimantName}
                </Text>
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  {quantityLabel(claim.quantity, claim.unit)}
                </Text>
                <Text style={[typography.caption, { color: colors.warning, fontWeight: '600' }]}>
                  {collectionWindow(claim.availableUntil)}
                </Text>
              </View>
            ))}
          </View>
        </Pressable>
      ) : null}

      {/* Closing soon and still unclaimed */}
      {!loading && closingSoon.length > 0 && (
        <View
          style={{
            flexDirection: 'row',
            gap: spacing.md,
            backgroundColor: colors.warningSoft,
            borderRadius: radius.lg,
            padding: spacing.lg,
          }}
        >
          <Ionicons name="timer-outline" size={20} color={colors.warning} />
          <Text style={[typography.body, { color: colors.warning, flex: 1, lineHeight: 21 }]}>
            {closingSoon.length === 1
              ? `${closingSoon[0].title} closes ${collectionWindow(closingSoon[0].availableUntil).toLowerCase()} and nobody has claimed it.`
              : `${closingSoon.length} listings close within the hour with nobody claiming them.`}
          </Text>
        </View>
      )}

      {/* Today's numbers */}
      <View style={{ gap: spacing.md }}>
        <Text style={[typography.caption, { color: colors.textSecondary }]}>TODAY</Text>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          {[
            { label: 'Listed now', value: live.length, tone: colors.text },
            { label: 'Waiting on you', value: pending.length, tone: colors.primary },
            { label: 'Collected', value: impact?.given ?? 0, tone: colors.success },
          ].map((stat) => (
            <View
              key={stat.label}
              style={{
                flex: 1,
                backgroundColor: colors.card,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.border,
                paddingVertical: spacing.lg,
                alignItems: 'center',
                gap: 3,
              }}
            >
              {loading ? (
                <Skeleton width={28} height={22} />
              ) : (
                <Text style={[typography.h2, { color: error ? colors.textSecondary : stat.tone }]}>
                  {error ? '—' : stat.value}
                </Text>
              )}
              <Text style={[typography.tiny, { color: colors.textSecondary, textAlign: 'center' }]}>
                {stat.label}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {/* What is up right now */}
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>YOUR LISTINGS</Text>
          <Pressable
            onPress={() => router.push('/(tabs)/discover')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="View all your listings"
          >
            <Text style={[typography.caption, { color: colors.primary, fontWeight: '600' }]}>
              View all
            </Text>
          </Pressable>
        </View>

        {loading ? (
          <Skeleton height={120} radius={radius.lg} />
        ) : live.length === 0 ? (
          <EmptyState
            icon="pricetags-outline"
            title="Nothing listed right now"
            message="Put up whatever will not keep. Households and NGOs nearby see it within seconds."
            actionLabel="List surplus food"
            onAction={() => router.push('/listing/new')}
          />
        ) : (
          <View
            style={{
              backgroundColor: colors.card,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              overflow: 'hidden',
            }}
          >
            {live.slice(0, 4).map((listing, i) => {
              const cat = CATEGORIES[listing.category];
              const closed = windowClosed(listing.availableUntil);
              return (
                <Pressable
                  key={listing.id}
                  onPress={() => router.push(`/listing/${listing.id}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${listing.title}, ${quantityLabel(listing.remainingQuantity, listing.unit)} left`}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    padding: spacing.md,
                    borderTopWidth: i === 0 ? 0 : 1,
                    borderTopColor: colors.border,
                    opacity: pressed ? 0.8 : 1,
                  })}
                >
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: radius.sm,
                      backgroundColor: cat.tint,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name={cat.icon} size={18} color={cat.color} />
                  </View>
                  <View style={{ flex: 1, gap: 1 }}>
                    <Text style={[typography.body, { color: colors.text }]} numberOfLines={1}>
                      {listing.title}
                    </Text>
                    <Text style={[typography.tiny, { color: colors.textSecondary }]}>
                      {quantityLabel(listing.remainingQuantity, listing.unit)} left ·{' '}
                      {listing.kind === 'donation' ? 'Donation' : `₹${listing.price}`}
                    </Text>
                  </View>
                  <Text
                    style={[
                      typography.tiny,
                      { color: closed ? colors.danger : colors.textSecondary, fontWeight: '600' },
                    ]}
                  >
                    {collectionWindow(listing.availableUntil)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
}
