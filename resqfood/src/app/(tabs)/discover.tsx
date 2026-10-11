import React, { useMemo, useState } from 'react';
import { View, Text, FlatList, Pressable, RefreshControl, ScrollView, Platform, Alert } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuthStore } from '../../store/authStore';
import { useMarketplace } from '../../hooks/useMarketplace';
import {
  useMarketplaceStore,
  nearby,
  isAvailable,
  needsAction,
} from '../../store/marketplaceStore';
import { ListingCard } from '../../components/marketplace/ListingCard';
import { EmptyState } from '../../components/ui/EmptyState';
import { Banner } from '../../components/ui/Banner';
import { Chip } from '../../components/ui/Chip';
import { Skeleton } from '../../components/ui/Skeleton';
import { DISCOVER_CONFIG } from '../../constants/marketplace';
import { CATEGORIES, CATEGORY_ORDER } from '../../constants/categories';
import { RADIUS_OPTIONS } from '../../utils/geo';
import { useSettingsStore } from '../../store/settingsStore';
import type { FoodCategory } from '../../types';

/**
 * Discover — one screen for all three account types.
 *
 * What a household, a restaurant and an NGO each see is decided by
 * `DISCOVER_CONFIG`, not by three near-identical screens. Adding a fourth
 * account type later means adding an entry to that file.
 */
export default function DiscoverTab() {
  const { colors, spacing, typography, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const { listings, claims, location, loading, refreshing, error, refresh } = useMarketplace();
  const clearError = useMarketplaceStore((s) => s.clearError);
  const removeListing = useMarketplaceStore((s) => s.removeListing);

  const config = DISCOVER_CONFIG[user?.accountType ?? 'consumer'];
  const [scopeKey, setScopeKey] = useState(config.scopes[0].key);

  // Opens at whatever the user set in settings; changing it here is a
  // one-off for this visit and does not overwrite the default.
  const defaultRadius = useSettingsStore((s) => s.searchRadiusKm);
  const [radiusKm, setRadiusKm] = useState<number>(defaultRadius);
  const [category, setCategory] = useState<FoodCategory | 'all'>('all');

  const scope = config.scopes.find((s) => s.key === scopeKey) ?? config.scopes[0];
  const pending = useMemo(() => (user ? needsAction(claims, user.id) : []), [claims, user]);

  const results = useMemo(() => {
    if (!user) return [];

    let pool = listings.filter((l) => scope.kinds.includes(l.kind));

    // "Your listings" is the only scope that shows your own food; every
    // other scope hides it, because you cannot claim from yourself.
    pool = scope.ownOnly
      ? pool.filter((l) => l.ownerId === user.id)
      : pool.filter((l) => l.ownerId !== user.id && isAvailable(l));

    if (category !== 'all') pool = pool.filter((l) => l.category === category);

    // Your own listings are not filtered by distance — you know where they are.
    return scope.ownOnly
      ? pool.map((l) => ({ ...l, distanceKm: 0 })).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      : nearby(pool, location, radiusKm);
  }, [listings, scope, category, radiusKm, location, user]);

  const categoriesPresent = useMemo(() => {
    const present = new Set(results.map((l) => l.category));
    return CATEGORY_ORDER.filter((c) => present.has(c) || c === category);
  }, [results, category]);

  function confirmRemove(id: string, title: string) {
    if (!user) return;
    const message = `Take down "${title}"? Anyone who has already requested it will be told it is gone.`;
    const doIt = () => removeListing(user.id, id);

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(message)) doIt();
      return;
    }
    Alert.alert('Take it down', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Take it down', style: 'destructive', onPress: doIt },
    ]);
  }

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.background }}
      data={loading ? [] : results}
      keyExtractor={(item) => item.id}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.lg,
        paddingHorizontal: spacing['2xl'],
        paddingBottom: spacing['4xl'],
        gap: spacing.md,
      }}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />
      }
      ListHeaderComponent={
        <View style={{ gap: spacing.lg, paddingBottom: spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.h1, { color: colors.text }]}>{config.title}</Text>
              <Text style={[typography.body, { color: colors.textSecondary, marginTop: 2 }]}>
                {config.subtitle}
              </Text>
            </View>
            <Pressable
              onPress={() => router.push('/orders')}
              accessibilityRole="button"
              accessibilityLabel={
                pending.length ? `Requests, ${pending.length} need attention` : 'Requests'
              }
              style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.card,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Ionicons name="receipt-outline" size={20} color={colors.text} />
              {pending.length > 0 && (
                <View
                  style={{
                    position: 'absolute',
                    top: -4,
                    right: -4,
                    minWidth: 18,
                    height: 18,
                    paddingHorizontal: 4,
                    borderRadius: 9,
                    backgroundColor: colors.badge,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 10, fontWeight: '700', color: colors.textOnBadge }}>
                    {pending.length}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>

          {error && <Banner tone="error" message={error} onDismiss={clearError} />}

          {config.canCreate && (
            <Pressable
              onPress={() => router.push('/listing/new')}
              accessibilityRole="button"
              accessibilityLabel="List surplus food"
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                backgroundColor: colors.primary,
                borderRadius: radius.lg,
                padding: spacing.lg,
                opacity: pressed ? 0.9 : 1,
              })}
            >
              <Ionicons name="add-circle" size={22} color={colors.textOnPrimary} />
              <View style={{ flex: 1 }}>
                <Text style={[typography.bodyStrong, { color: colors.textOnPrimary }]}>
                  List surplus food
                </Text>
                <Text style={[typography.caption, { color: colors.textOnPrimary, opacity: 0.85 }]}>
                  Sell it cheap or donate it — both take under a minute
                </Text>
              </View>
            </Pressable>
          )}

          {/* Scope — only rendered when there is a real choice to make */}
          {config.scopes.length > 1 && (
            <View
              style={{
                flexDirection: 'row',
                backgroundColor: colors.cardMuted,
                borderRadius: radius.md,
                padding: 3,
              }}
            >
              {config.scopes.map((s) => {
                const active = s.key === scopeKey;
                return (
                  <Pressable
                    key={s.key}
                    onPress={() => setScopeKey(s.key)}
                    accessibilityRole="button"
                    accessibilityLabel={s.label}
                    accessibilityState={{ selected: active }}
                    style={{
                      flex: 1,
                      alignItems: 'center',
                      paddingVertical: 9,
                      borderRadius: radius.sm,
                      backgroundColor: active ? colors.card : 'transparent',
                    }}
                  >
                    <Text
                      style={[
                        typography.caption,
                        {
                          color: active ? colors.text : colors.textSecondary,
                          fontWeight: active ? '700' : '600',
                        },
                      ]}
                    >
                      {s.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Distance — meaningless for your own listings, so it is hidden there */}
          {!scope.ownOnly && (
            <View style={{ gap: spacing.sm }}>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                WITHIN {radiusKm} KM
              </Text>
              <View style={{ height: 38 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    {RADIUS_OPTIONS.map((km) => (
                      <Chip
                        key={km}
                        label={`${km} km`}
                        selected={radiusKm === km}
                        onPress={() => setRadiusKm(km)}
                      />
                    ))}
                  </View>
                </ScrollView>
              </View>
            </View>
          )}

          {/* Category — only offered when there is more than one on screen */}
          {categoriesPresent.length > 1 && (
            <View style={{ height: 38 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <Chip label="All" selected={category === 'all'} onPress={() => setCategory('all')} />
                  {categoriesPresent.map((c) => (
                    <Chip
                      key={c}
                      label={CATEGORIES[c].label}
                      icon={CATEGORIES[c].icon}
                      selected={category === c}
                      onPress={() => setCategory(category === c ? 'all' : c)}
                    />
                  ))}
                </View>
              </ScrollView>
            </View>
          )}

          {!loading && results.length > 0 && (
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              {results.length} {results.length === 1 ? 'listing' : 'listings'}
              {scope.ownOnly ? '' : `, nearest first`}
            </Text>
          )}
        </View>
      }
      ListEmptyComponent={
        loading ? (
          <View style={{ gap: spacing.md }}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={140} radius={radius.lg} />
            ))}
          </View>
        ) : (
          <EmptyState
            icon={scope.ownOnly ? 'pricetags-outline' : 'compass-outline'}
            title={scope.emptyTitle}
            message={scope.emptyMessage}
            actionLabel={
              config.canCreate && scope.ownOnly
                ? 'List something'
                : radiusKm < 25
                  ? 'Search a wider area'
                  : undefined
            }
            onAction={
              config.canCreate && scope.ownOnly
                ? () => router.push('/listing/new')
                : radiusKm < 25
                  ? () => setRadiusKm(25)
                  : undefined
            }
          />
        )
      }
      renderItem={({ item }) => (
        <ListingCard
          listing={item}
          onPress={() => router.push(`/listing/${item.id}`)}
          showOwnerActions={scope.ownOnly}
          onRemove={scope.ownOnly ? () => confirmRemove(item.id, item.title) : undefined}
        />
      )}
    />
  );
}
