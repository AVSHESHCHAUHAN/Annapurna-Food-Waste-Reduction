import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { freshnessOf } from '../../utils/dates';
import type { RecipeMatch } from '../../utils/recipeMatch';

/**
 * A suggested recipe, showing exactly which of the user's own items it
 * would use — the ticked list is the whole point, because it is what makes
 * the suggestion trustworthy rather than generic.
 */
export function RecipeCard({ match, onPress }: { match: RecipeMatch; onPress: () => void }) {
  const { colors, spacing, typography, radius } = useTheme();
  const { recipe, uses, missing, urgent } = match;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${recipe.name}, ${recipe.timeMinutes} minutes, uses ${uses.length} of your items`}
      style={({ pressed }) => ({
        backgroundColor: colors.card,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: urgent.length ? colors.warning : colors.border,
        padding: spacing.lg,
        gap: spacing.md,
        opacity: pressed ? 0.9 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={[typography.h3, { color: colors.text }]}>{recipe.name}</Text>
          <Text style={[typography.caption, { color: colors.textSecondary, lineHeight: 18 }]}>
            {recipe.description}
          </Text>
        </View>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            backgroundColor: colors.cardMuted,
            borderRadius: radius.pill,
            paddingVertical: 4,
            paddingHorizontal: 9,
          }}
        >
          <Ionicons name="time-outline" size={12} color={colors.textSecondary} />
          <Text style={[typography.tiny, { color: colors.textSecondary }]}>{recipe.timeMinutes}m</Text>
        </View>
      </View>

      {/* What of yours it uses */}
      <View style={{ gap: 5 }}>
        {uses.map((item) => {
          const pressing = freshnessOf(item.expiryDate) !== 'fresh';
          return (
            <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <Ionicons name="checkmark-circle" size={14} color={pressing ? colors.warning : colors.success} />
              <Text
                style={[
                  typography.caption,
                  { color: pressing ? colors.warning : colors.text, fontWeight: pressing ? '600' : '400' },
                ]}
              >
                {item.name}
                {pressing ? ' — needs using' : ''}
              </Text>
            </View>
          );
        })}
      </View>

      {missing.length > 0 && (
        <Text style={[typography.caption, { color: colors.textSecondary }]}>
          You'll also need: {missing.map((m) => m.label.toLowerCase()).join(', ')}
        </Text>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Text style={[typography.caption, { color: colors.primary, fontWeight: '600' }]}>
          See how to cook it
        </Text>
        <Ionicons name="arrow-forward" size={13} color={colors.primary} />
      </View>
    </Pressable>
  );
}
