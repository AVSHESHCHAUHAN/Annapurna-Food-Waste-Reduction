import React, { useMemo } from 'react';
import { View, Text, Pressable, ScrollView, RefreshControl } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuthStore } from '../../store/authStore';
import { useMarketplace } from '../../hooks/useMarketplace';
import { useNotifications } from '../../hooks/useNotifications';
import { useSettingsStore } from '../../store/settingsStore';
import { nearby, isAvailable, myRequests, marketplaceImpact } from '../../store/marketplaceStore';
import { Skeleton } from '../../components/ui/Skeleton';
import { Banner } from '../../components/ui/Banner';
import { EmptyState } from '../../components/ui/EmptyState';
import { CATEGORIES } from '../../constants/categories';
import { collectionWindow, greetingFor } from '../../utils/dates';
import { formatDistance } from '../../utils/geo';
import { quantityLabel } from '../../utils/units';

/**
 * Home for an NGO.
 *
 * The job is collection logistics: what is available, how far, and how long
 * is left to get there. So the first number is portions available nearby, not
 * money — an NGO is counting meals, and a rupee figure would be the wrong
 * unit for the work.
 */
export function NgoHome() {
  const { colors, spacing, typography, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const { listings, claims, location, loading, refreshing, error, refresh } = useMarketplace();
  const { unreadCount } = useNotifications();
  const radiusKm = useSettingsStore((s) => s.searchRadiusKm);

  const donations = useMemo(
    () =>
      nearby(
        listings.filter((l) => l.kind === 'donation' && l.ownerId !== user?.id && isAvailable(l)),
        location,
        radiusKm
      ),
    [listings, location, radiusKm, user]
  );

  const portions = useMemo(() => donations.reduce((sum, l) => sum + l.remainingQuantity, 0), [donations]);

  const mine = useMemo(() => (user ? myRequests(claims, user.id) : []), [claims, user]);
  const toCollect = useMemo(() => mine.filter((c) => c.status === 'accepted'), [mine]);
  const awaiting = useMemo(() => mine.filter((c) => c.status === 'pending'), [mine]);
  const impact = useMemo(() => (user ? marketplaceImpact(claims, user.id) : null), [claims, user]);

  const firstName = (user?.name ?? '').split(' ')[0];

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
            Food waiting to be collected near you.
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

      {/* Collections already confirmed — these have a deadline attached */}
      {!loading && toCollect.length > 0 && (
        <Pressable
          onPress={() => router.push('/(tabs)/requests')}
          accessibilityRole="button"
          accessibilityLabel={`${toCollect.length} collections confirmed and waiting`}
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
            <Ionicons name="bag-check" size={17} color={colors.primaryDark} />
            <Text style={[typography.bodyStrong, { color: colors.primaryDark, flex: 1 }]}>
              {toCollect.length} to collect
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.primaryDark} />
          </View>

          <View style={{ padding: spacing.lg, gap: spacing.md }}>
            {toCollect.slice(0, 3).map((claim) => (
              <View key={claim.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <View style={{ flex: 1, gap: 1 }}>
                  <Text style={[typography.body, { color: colors.text }]} numberOfLines={1}>
                    {claim.listingTitle}
                  </Text>
                  <Text style={[typography.tiny, { color: colors.textSecondary }]} numberOfLines={1}>
                    {claim.ownerName} · {claim.area}
                  </Text>
                </View>
                <Text style={[typography.caption, { color: colors.warning, fontWeight: '600' }]}>
                  {collectionWindow(claim.availableUntil)}
                </Text>
              </View>
            ))}
          </View>
        </Pressable>
      )}

      {/* The numbers that matter to an NGO: meals and distance, not rupees */}
      <View style={{ gap: spacing.md }}>
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          WITHIN {radiusKm} KM
        </Text>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          {[
            { label: 'Portions available', value: portions },
            { label: 'Awaiting reply', value: awaiting.length },
            { label: 'Collected', value: impact?.received ?? 0 },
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
                <Skeleton width={30} height={22} />
              ) : (
                <Text style={[typography.h2, { color: error ? colors.textSecondary : colors.text }]}>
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

      {/* Nearest donations */}
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>NEAREST FIRST</Text>
          <Pressable
            onPress={() => router.push('/(tabs)/discover')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="See everything available"
          >
            <Text style={[typography.caption, { color: colors.primary, fontWeight: '600' }]}>
              See all
            </Text>
          </Pressable>
        </View>

        {loading ? (
          <Skeleton height={140} radius={radius.lg} />
        ) : donations.length === 0 ? (
          <EmptyState
            icon="heart-outline"
            title="Nothing donated nearby"
            message="No businesses within this distance have surplus up right now. Widening the search in settings usually helps — donations tend to appear around closing time."
            actionLabel="Search a wider area"
            onAction={() => router.push('/settings')}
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
            {donations.slice(0, 4).map((listing, i) => {
              const cat = CATEGORIES[listing.category];
              return (
                <Pressable
                  key={listing.id}
                  onPress={() => router.push(`/listing/${listing.id}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${listing.title} from ${listing.ownerName}, ${formatDistance(listing.distanceKm)} away`}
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
                    <Text style={[typography.tiny, { color: colors.textSecondary }]} numberOfLines={1}>
                      {quantityLabel(listing.remainingQuantity, listing.unit)} ·{' '}
                      {formatDistance(listing.distanceKm)} · {listing.area}
                    </Text>
                  </View>
                  <Text style={[typography.tiny, { color: colors.textSecondary, fontWeight: '600' }]}>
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
