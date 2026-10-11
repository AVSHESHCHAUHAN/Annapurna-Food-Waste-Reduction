import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, Platform, Alert } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/ui/Screen';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { LoadFailed } from '../../components/ui/LoadFailed';
import { useAuthStore } from '../../store/authStore';
import { useInventory } from '../../hooks/useInventory';
import { useInventoryStore, activeItems } from '../../store/inventoryStore';
import { CATEGORIES } from '../../constants/categories';
import { daysUntil, expiryLabel } from '../../utils/dates';
import { quantityLabel } from '../../utils/units';
import type { FoodItem } from '../../types';

type IconName = keyof typeof Ionicons.glyphMap;

type Group = {
  key: string;
  title: string;
  tone: 'danger' | 'warning' | 'neutral';
  items: FoodItem[];
};

export default function ExpiringScreen() {
  const { colors, spacing, typography, radius } = useTheme();
  const user = useAuthStore((s) => s.user);
  const { items, loading, error, refresh } = useInventory();
  const markConsumed = useInventoryStore((s) => s.markConsumed);
  const discard = useInventoryStore((s) => s.discard);
  const [busyId, setBusyId] = useState<string | null>(null);

  const groups = useMemo<Group[]>(() => {
    const live = activeItems(items);
    const bucket = (predicate: (d: number) => boolean) =>
      live
        .filter((i) => predicate(daysUntil(i.expiryDate)))
        .sort((a, b) => daysUntil(a.expiryDate) - daysUntil(b.expiryDate));

    const all: Group[] = [
      { key: 'expired', title: 'Already past their date', tone: 'danger', items: bucket((d) => d < 0) },
      { key: 'today', title: 'Expiring today', tone: 'danger', items: bucket((d) => d === 0) },
      { key: 'tomorrow', title: 'Expiring tomorrow', tone: 'warning', items: bucket((d) => d === 1) },
      { key: 'week', title: 'Expiring this week', tone: 'warning', items: bucket((d) => d >= 2 && d <= 7) },
    ];
    return all.filter((g) => g.items.length > 0);
  }, [items]);

  async function useIt(item: FoodItem) {
    if (!user) return;
    setBusyId(item.id);
    await markConsumed(user.id, item.id);
    setBusyId(null);
  }

  function throwOut(item: FoodItem) {
    if (!user) return;
    const doIt = async () => {
      setBusyId(item.id);
      // Recorded as waste, not just deleted — this is what makes the figures
      // on the impact screen mean anything.
      await discard(user.id, item.id);
      setBusyId(null);
    };
    const message = `Log ${item.name} as thrown away? It will count towards food wasted, not food saved.`;

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(message)) doIt();
      return;
    }
    Alert.alert('Threw it out', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log it', style: 'destructive', onPress: doIt },
    ]);
  }

  const total = groups.reduce((sum, g) => sum + g.items.length, 0);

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
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{ width: 40, height: 40, justifyContent: 'center' }}
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[typography.h2, { color: colors.text }]}>Needs using</Text>
          {total > 0 && (
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              {total} {total === 1 ? 'item' : 'items'}, soonest first
            </Text>
          )}
        </View>
      </View>

      {loading ? (
        <View style={{ gap: spacing.lg }}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={116} radius={radius.lg} />
          ))}
        </View>
      ) : error ? (
        // Never "nothing urgent" on a failure. This screen is what the expiry
        // notification opens, so a silent failure here would reassure someone
        // about food that may be going off.
        <LoadFailed message={error} onRetry={refresh} subject="your food" />
      ) : groups.length === 0 ? (
        <EmptyState
          icon="checkmark-circle-outline"
          title="Nothing urgent"
          message="Everything in your kitchen has more than a week left. Check back in a few days."
          actionLabel="Back to My Food"
          onAction={() => router.replace('/(tabs)/food')}
        />
      ) : (
        <View style={{ gap: spacing['2xl'], paddingBottom: spacing.xl }}>
          {groups.map((group) => {
            const tone =
              group.tone === 'danger' ? colors.danger : group.tone === 'warning' ? colors.warning : colors.textSecondary;
            return (
              <View key={group.key} style={{ gap: spacing.md }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: tone }} />
                  <Text style={[typography.bodyStrong, { color: colors.text, flex: 1 }]}>
                    {group.title}
                  </Text>
                  <Text style={[typography.caption, { color: colors.textSecondary }]}>
                    {group.items.length}
                  </Text>
                </View>

                {group.items.map((item) => (
                  <ExpiringRow
                    key={item.id}
                    item={item}
                    busy={busyId === item.id}
                    onOpen={() => router.push(`/food/${item.id}`)}
                    onUse={() => useIt(item)}
                    onCook={() => router.push({ pathname: '/ai', params: { q: `What can I cook with ${item.name}?` } })}
                    onDiscard={() => throwOut(item)}
                  />
                ))}
              </View>
            );
          })}

          {/* Food safety: the app never rules on whether something is edible. */}
          <View
            style={{
              flexDirection: 'row',
              gap: spacing.md,
              backgroundColor: colors.cardMuted,
              borderRadius: radius.lg,
              padding: spacing.lg,
            }}
          >
            <Ionicons name="information-circle-outline" size={18} color={colors.textSecondary} />
            <Text style={[typography.caption, { color: colors.textSecondary, flex: 1, lineHeight: 19 }]}>
              Dates here are the ones you recorded. Whether something is still good depends on the
              packaging and how it was stored — check it yourself before eating anything past its date.
            </Text>
          </View>
        </View>
      )}
    </Screen>
  );
}

function ExpiringRow({
  item,
  busy,
  onOpen,
  onUse,
  onCook,
  onDiscard,
}: {
  item: FoodItem;
  busy: boolean;
  onOpen: () => void;
  onUse: () => void;
  onCook: () => void;
  onDiscard: () => void;
}) {
  const { colors, spacing, typography, radius } = useTheme();
  const cat = CATEGORIES[item.category];
  const days = daysUntil(item.expiryDate);
  const tone = days < 0 ? colors.danger : days <= 1 ? colors.warning : colors.textSecondary;

  const actions: { icon: IconName; label: string; onPress: () => void; danger?: boolean }[] = [
    { icon: 'checkmark-done', label: 'Used it', onPress: onUse },
    { icon: 'restaurant-outline', label: 'Cook it', onPress: onCook },
    { icon: 'trash-outline', label: 'Threw it', onPress: onDiscard, danger: true },
  ];

  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        opacity: busy ? 0.5 : 1,
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, ${expiryLabel(item.expiryDate)}`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          padding: spacing.md,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: radius.md,
            backgroundColor: cat.tint,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={cat.icon} size={20} color={cat.color} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={[typography.caption, { color: tone, fontWeight: '600' }]}>
            {expiryLabel(item.expiryDate)} · {quantityLabel(item.quantity, item.unit)}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
      </Pressable>

      <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border }}>
        {actions.map((action, i) => (
          <Pressable
            key={action.label}
            onPress={action.onPress}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`${action.label}: ${item.name}`}
            style={({ pressed }) => ({
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              paddingVertical: spacing.md,
              borderLeftWidth: i === 0 ? 0 : 1,
              borderLeftColor: colors.border,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Ionicons
              name={action.icon}
              size={15}
              color={action.danger ? colors.danger : colors.primary}
            />
            <Text
              style={[
                typography.caption,
                { color: action.danger ? colors.danger : colors.primary, fontWeight: '600' },
              ]}
            >
              {action.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
