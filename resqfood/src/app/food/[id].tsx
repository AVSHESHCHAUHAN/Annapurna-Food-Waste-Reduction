import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, Platform, Alert } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/ui/Screen';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { FreshnessBadge } from '../../components/food/FreshnessBadge';
import { Skeleton } from '../../components/ui/Skeleton';
import { LoadFailed } from '../../components/ui/LoadFailed';
import { useAuthStore } from '../../store/authStore';
import { useInventory } from '../../hooks/useInventory';
import { useInventoryStore, statusOf } from '../../store/inventoryStore';
import { CATEGORIES, STORAGE_LOCATIONS, STORAGE_TIPS } from '../../constants/categories';
import { expiryLabel, formatDate, daysUntil } from '../../utils/dates';
import { recipesUsing } from '../../utils/recipeMatch';
import { quantityLabel } from '../../utils/units';

export default function FoodDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, typography, radius } = useTheme();
  const user = useAuthStore((s) => s.user);
  const { items, loading, error, refresh } = useInventory();
  const markConsumed = useInventoryStore((s) => s.markConsumed);
  const remove = useInventoryStore((s) => s.remove);
  const update = useInventoryStore((s) => s.update);
  const [busy, setBusy] = useState<'consume' | 'delete' | 'restore' | null>(null);

  const item = useMemo(() => items.find((i) => i.id === id), [items, id]);
  const suggestions = useMemo(() => (item ? recipesUsing(item, items) : []), [item, items]);

  // Opened straight from a link or a reload, the inventory may not be here
  // yet — "not found" would be a lie for another half-second.
  if (loading && !item) {
    return (
      <Screen>
        <View style={{ paddingTop: spacing.lg, paddingBottom: spacing.xl }}>
          <BackButton />
        </View>
        <View style={{ gap: spacing.lg }}>
          <Skeleton height={72} radius={radius.lg} />
          <Skeleton height={88} radius={radius.lg} />
          <Skeleton height={180} radius={radius.lg} />
        </View>
      </Screen>
    );
  }

  // A failed load is not a deleted item, and saying so would send someone
  // looking for food they still have.
  if (!item && error) {
    return (
      <Screen>
        <View style={{ paddingTop: spacing.lg }}>
          <BackButton />
        </View>
        <LoadFailed message={error} onRetry={refresh} subject="this item" />
      </Screen>
    );
  }

  if (!item) {
    return (
      <Screen>
        <View style={{ paddingTop: spacing.lg }}>
          <BackButton />
        </View>
        <EmptyState
          icon="help-circle-outline"
          title="Item not found"
          message="This item is no longer in your inventory."
          actionLabel="Back to My Food"
          onAction={() => router.replace('/(tabs)/food')}
        />
      </Screen>
    );
  }

  const category = CATEGORIES[item.category];
  const storage = STORAGE_LOCATIONS[item.storageLocation];
  const status = statusOf(item);
  const days = daysUntil(item.expiryDate);
  const tip = STORAGE_TIPS[item.category];

  async function onConsume() {
    if (!user || !item) return;
    setBusy('consume');
    await markConsumed(user.id, item.id);
    setBusy(null);
    router.back();
  }

  async function onRestore() {
    if (!user || !item) return;
    setBusy('restore');
    await update(user.id, item.id, { consumed: false });
    setBusy(null);
  }

  function onDelete() {
    if (!user || !item) return;
    const doDelete = async () => {
      setBusy('delete');
      await remove(user.id, item.id);
      setBusy(null);
      router.back();
    };

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Remove ${item.name} from your inventory?`)) {
        doDelete();
      }
      return;
    }
    Alert.alert('Remove item', `Remove ${item.name} from your inventory?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: doDelete },
    ]);
  }

  return (
    <Screen scroll>
      <View style={{ paddingTop: spacing.lg, paddingBottom: spacing.xl }}>
        <BackButton />
      </View>

      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: radius.lg,
            backgroundColor: category.tint,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={category.icon} size={33} color={category.color} />
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={[typography.h1, { color: colors.text }]} numberOfLines={3}>
            {item.name}
          </Text>
          <Text style={[typography.body, { color: colors.textSecondary }]}>
            {quantityLabel(item.quantity, item.unit)} · {category.label}
          </Text>
        </View>
      </View>

      {/* Status */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: colors.card,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          padding: spacing.lg,
          marginTop: spacing.xl,
        }}
      >
        <View style={{ gap: 5 }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {item.consumed ? 'Already used' : expiryLabel(item.expiryDate)}
          </Text>
          <Text style={[typography.h2, { color: colors.text }]}>
            {item.consumed
              ? 'Used'
              : days < 0
                ? `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} past`
                : `${days} ${days === 1 ? 'day' : 'days'} left`}
          </Text>
        </View>
        {!item.consumed && <FreshnessBadge status={status} />}
      </View>

      {/* Details */}
      <View
        style={{
          backgroundColor: colors.card,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          marginTop: spacing.lg,
          overflow: 'hidden',
        }}
      >
        <DetailRow icon="calendar-outline" label="Best before" value={formatDate(item.expiryDate)} first />
        <DetailRow icon="bag-handle-outline" label="Purchased" value={formatDate(item.purchaseDate)} />
        <DetailRow icon={storage.icon} label="Stored in" value={storage.label} />
        {item.price !== undefined && (
          <DetailRow icon="cash-outline" label="Price" value={`₹${item.price}`} />
        )}
        {item.notes && <DetailRow icon="create-outline" label="Notes" value={item.notes} />}
      </View>

      {/* Storage guidance — never a safety verdict, only a keeping-it-well tip. */}
      {tip && !item.consumed && (
        <View
          style={{
            flexDirection: 'row',
            gap: spacing.md,
            backgroundColor: colors.primarySoft,
            borderRadius: radius.lg,
            padding: spacing.lg,
            marginTop: spacing.lg,
          }}
        >
          <Ionicons name="bulb-outline" size={18} color={colors.primaryDark} />
          <Text style={[typography.caption, { color: colors.primaryDark, flex: 1, lineHeight: 19 }]}>
            {tip}
          </Text>
        </View>
      )}

      {status === 'expired' && !item.consumed && (
        <View
          style={{
            flexDirection: 'row',
            gap: spacing.md,
            backgroundColor: colors.warningSoft,
            borderRadius: radius.lg,
            padding: spacing.lg,
            marginTop: spacing.lg,
          }}
        >
          <Ionicons name="information-circle-outline" size={18} color={colors.warning} />
          <Text style={[typography.caption, { color: colors.warning, flex: 1, lineHeight: 19 }]}>
            This is past the date you recorded. Check the packaging and how it has been stored before
            deciding whether to use it.
          </Text>
        </View>
      )}

      {/* Actions */}
      <View style={{ gap: spacing.md, marginTop: spacing['2xl'] }}>
        {item.consumed ? (
          <Button
            label="Put back in inventory"
            onPress={onRestore}
            loading={busy === 'restore'}
            size="lg"
            fullWidth
            variant="secondary"
            icon="arrow-undo-outline"
          />
        ) : (
          <Button
            label="Mark as used"
            onPress={onConsume}
            loading={busy === 'consume'}
            size="lg"
            fullWidth
            icon="checkmark-done"
          />
        )}

        {!item.consumed && (
          <Button
            label={
              suggestions.length > 0
                ? `Cook with this — ${suggestions.length} ${suggestions.length === 1 ? 'idea' : 'ideas'}`
                : 'Ask Annapurna AI about this'
            }
            onPress={() =>
              router.push({ pathname: '/ai', params: { q: `What can I cook with ${item.name}?` } })
            }
            variant="secondary"
            size="lg"
            fullWidth
            icon="sparkles-outline"
          />
        )}

        <Pressable
          onPress={onDelete}
          disabled={busy === 'delete'}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${item.name}`}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            height: 50,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: colors.danger,
            opacity: pressed || busy === 'delete' ? 0.65 : 1,
          })}
        >
          <Ionicons name="trash-outline" size={18} color={colors.danger} />
          <Text style={[typography.bodyStrong, { color: colors.danger }]}>
            {busy === 'delete' ? 'Removing…' : 'Remove from inventory'}
          </Text>
        </Pressable>
      </View>
    </Screen>
  );
}

function BackButton() {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => router.back()}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel="Go back"
      style={{ width: 40, height: 40, justifyContent: 'center' }}
    >
      <Ionicons name="arrow-back" size={22} color={colors.text} />
    </Pressable>
  );
}

function DetailRow({
  icon,
  label,
  value,
  first = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  first?: boolean;
}) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.lg,
        paddingHorizontal: spacing.lg,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.border,
      }}
    >
      <Ionicons name={icon} size={18} color={colors.textSecondary} />
      <Text style={[typography.body, { color: colors.textSecondary, flex: 1 }]}>{label}</Text>
      {/* Notes are free text with no length cap on the add form. */}
      <Text
        style={[typography.bodyStrong, { color: colors.text, flexShrink: 1, textAlign: 'right' }]}
        numberOfLines={3}
      >
        {value}
      </Text>
    </View>
  );
}
