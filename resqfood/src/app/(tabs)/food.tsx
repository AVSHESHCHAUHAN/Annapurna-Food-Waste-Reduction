import React, { useMemo, useState } from 'react';
import { View, Text, FlatList, RefreshControl, Pressable, TextInput, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';
import { useInventory } from '../../hooks/useInventory';
import {
  activeItems,
  statusOf,
  byUrgency,
  inventoryCounts,
} from '../../store/inventoryStore';
import { FoodCard } from '../../components/food/FoodCard';
import { FoodCardSkeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import { Chip } from '../../components/ui/Chip';
import { CATEGORIES, CATEGORY_ORDER } from '../../constants/categories';
import type { FoodCategory } from '../../types';

type StatusFilter = 'all' | 'expiring' | 'fresh' | 'expired' | 'used';

export default function FoodTab() {
  const { colors, spacing, typography, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const { items, loading, refreshing, error, refresh } = useInventory();

  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [category, setCategory] = useState<FoodCategory | 'all'>('all');

  const counts = useMemo(() => inventoryCounts(items), [items]);
  const usedCount = useMemo(() => items.filter((i) => i.consumed).length, [items]);

  const visible = useMemo(() => {
    let list = status === 'used' ? items.filter((i) => i.consumed) : activeItems(items);

    if (status === 'expiring') list = list.filter((i) => statusOf(i) === 'expiring');
    if (status === 'fresh') list = list.filter((i) => statusOf(i) === 'fresh');
    if (status === 'expired') list = list.filter((i) => statusOf(i) === 'expired');

    if (category !== 'all') list = list.filter((i) => i.category === category);

    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (i) => i.name.toLowerCase().includes(q) || CATEGORIES[i.category].label.toLowerCase().includes(q)
      );
    }

    return byUrgency(list);
  }, [items, status, category, query]);

  const statusFilters: { key: StatusFilter; label: string; count: number; accent?: string }[] = [
    { key: 'all', label: 'All', count: counts.total },
    { key: 'expiring', label: 'Use soon', count: counts.expiring, accent: colors.warning },
    { key: 'expired', label: 'Past date', count: counts.expired, accent: colors.danger },
    { key: 'fresh', label: 'Fresh', count: counts.fresh },
    { key: 'used', label: 'Used', count: usedCount },
  ];

  const isFiltering = query.trim().length > 0 || status !== 'all' || category !== 'all';

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
      {/* Header */}
      <View style={{ paddingHorizontal: spacing['2xl'], paddingTop: spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <Text style={[typography.h1, { color: colors.text }]}>My Food</Text>
            <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
              {counts.total} {counts.total === 1 ? 'item' : 'items'} in your kitchen
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/food/add')}
            accessibilityRole="button"
            accessibilityLabel="Add food item"
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: radius.md,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Ionicons name="add" size={25} color={colors.textOnPrimary} />
          </Pressable>
        </View>

        {/* Search */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 9,
            height: 46,
            paddingHorizontal: spacing.lg,
            borderRadius: radius.md,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            marginTop: spacing.lg,
          }}
        >
          <Ionicons name="search" size={17} color={colors.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search groceries…"
            placeholderTextColor={colors.textSecondary}
            accessibilityLabel="Search groceries"
            style={{ flex: 1, fontSize: 15, color: colors.text, outlineStyle: 'none' } as any}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityRole="button"
            accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={17} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>
      </View>

      {/* Filter rows.
          Each row is wrapped in a fixed-height View: a horizontal ScrollView
          has no intrinsic height of its own, so without this the two rows
          collapse onto each other. */}
      <View style={{ height: 36, marginTop: spacing.lg }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing['2xl'] }}
        >
          {statusFilters.map((f) => (
            <Chip
              key={f.key}
              label={f.label}
              count={f.count}
              selected={status === f.key}
              accent={f.accent}
              onPress={() => setStatus(f.key)}
            />
          ))}
        </ScrollView>
      </View>

      <View style={{ height: 36, marginTop: spacing.sm, marginBottom: spacing.lg }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing['2xl'] }}
        >
          <Chip label="All types" selected={category === 'all'} onPress={() => setCategory('all')} />
          {CATEGORY_ORDER.map((c) => (
            <Chip
              key={c}
              label={CATEGORIES[c].label}
              icon={CATEGORIES[c].icon}
              selected={category === c}
              onPress={() => setCategory(category === c ? 'all' : c)}
            />
          ))}
        </ScrollView>
      </View>

      {/* List */}
      {loading ? (
        <View style={{ paddingHorizontal: spacing['2xl'], gap: spacing.md }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <FoodCardSkeleton key={i} />
          ))}
        </View>
      ) : error ? (
        <EmptyState
          icon="cloud-offline-outline"
          tone="error"
          title="Could not load your food"
          message={error}
          actionLabel="Try again"
          onAction={refresh}
        />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(i) => i.id}
          renderItem={({ item }) => (
            <FoodCard item={item} onPress={() => router.push(`/food/${item.id}`)} />
          )}
          contentContainerStyle={{
            paddingHorizontal: spacing['2xl'],
            paddingBottom: spacing['4xl'],
            gap: spacing.md,
            flexGrow: 1,
          }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            isFiltering ? (
              <EmptyState
                icon="search-outline"
                title="Nothing matches"
                message="No food here with those filters. Try clearing them."
                actionLabel="Clear filters"
                onAction={() => {
                  setQuery('');
                  setStatus('all');
                  setCategory('all');
                }}
              />
            ) : (
              <EmptyState
                icon="basket-outline"
                title="Your fridge is waiting"
                message="Add what you have at home and Annapurna will tell you what to use first."
                actionLabel="Add your first item"
                onAction={() => router.push('/food/add')}
              />
            )
          }
        />
      )}
    </View>
  );
}
