import React from 'react';
import { View, Text, Pressable, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { CATEGORIES, STORAGE_LOCATIONS } from '../../constants/categories';
import { expiryLabel, freshnessOf } from '../../utils/dates';
import { quantityLabel } from '../../utils/units';
import { FreshnessBadge } from './FreshnessBadge';
import type { FoodItem } from '../../types';

/**
 * One row in the inventory.
 *
 * The coloured stripe down the left edge repeats the freshness status, so
 * a long list can be scanned for problems without reading every badge.
 */
export function FoodCard({ item, onPress }: { item: FoodItem; onPress?: () => void }) {
  const { colors, spacing, typography, radius } = useTheme();
  const category = CATEGORIES[item.category];
  const status = freshnessOf(item.expiryDate);
  const storage = STORAGE_LOCATIONS[item.storageLocation];

  const stripe =
    status === 'fresh' ? colors.success : status === 'expiring' ? colors.warning : colors.danger;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${item.quantity} ${item.unit}, ${expiryLabel(item.expiryDate)}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'stretch',
        backgroundColor: colors.card,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: 'hidden',
        opacity: pressed ? 0.85 : item.consumed ? 0.55 : 1,
      })}
    >
      <View style={{ width: 4, backgroundColor: item.consumed ? colors.border : stripe }} />

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          padding: spacing.md,
          flex: 1,
        }}
      >
        {/* The photo, when there is one — otherwise the category tile, which
            is the same visual language used everywhere else in the app. */}
        <View
          style={{
            width: 46,
            height: 46,
            borderRadius: radius.md,
            backgroundColor: item.imageUrl ? colors.cardMuted : category.tint,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {item.imageUrl ? (
            <Image source={{ uri: item.imageUrl }} style={{ width: 46, height: 46 }} resizeMode="cover" />
          ) : (
            <Ionicons name={category.icon} size={22} color={category.color} />
          )}
        </View>

        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text
              numberOfLines={1}
              style={[
                typography.bodyStrong,
                {
                  color: colors.text,
                  flexShrink: 1,
                  textDecorationLine: item.consumed ? 'line-through' : 'none',
                },
              ]}
            >
              {item.name}
            </Text>
            <Text
              numberOfLines={1}
              style={[typography.caption, { color: colors.textSecondary, flexShrink: 0 }]}
            >
              {quantityLabel(item.quantity, item.unit)}
            </Text>
          </View>

          <Text style={[typography.caption, { color: colors.textSecondary }]} numberOfLines={1}>
            {item.consumed ? 'Marked as used' : expiryLabel(item.expiryDate)} · {storage.label}
          </Text>
        </View>

        {item.consumed ? (
          <Ionicons name="checkmark-done" size={19} color={colors.textSecondary} />
        ) : (
          <FreshnessBadge status={status} compact />
        )}
      </View>
    </Pressable>
  );
}
