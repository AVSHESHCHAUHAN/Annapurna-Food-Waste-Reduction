import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { CATEGORIES } from '../../constants/categories';
import type { CategoryWaste } from '../../utils/analytics';

/**
 * What gets thrown away, by category, worst first.
 *
 * One series, so there is no legend and no per-category colour: the bars all
 * wear the same hue and the category is named in words beside its icon.
 * Painting each bar a different colour would imply the colours mean something
 * beyond "this is a different row", which they would not.
 */
export function CategoryBars({ data }: { data: CategoryWaste[] }) {
  const { colors, spacing, typography } = useTheme();
  const peak = Math.max(1, ...data.map((d) => d.count));

  return (
    <View style={{ gap: spacing.md }}>
      {data.map((row) => {
        const category = CATEGORIES[row.category];
        const width = `${Math.max(6, (row.count / peak) * 100)}%` as const;

        return (
          <View
            key={row.category}
            accessible
            accessibilityRole="text"
            accessibilityLabel={`${category.label}: ${row.count} thrown away${
              row.value > 0 ? `, about ₹${row.value}` : ''
            }`}
            style={{ gap: 5 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <Ionicons name={category.icon} size={13} color={colors.textSecondary} />
              <Text style={[typography.caption, { color: colors.text, flex: 1 }]} numberOfLines={1}>
                {category.label}
              </Text>
              <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '700' }]}>
                {row.count}
              </Text>
              {row.value > 0 && (
                <Text style={[typography.tiny, { color: colors.textSecondary }]}>₹{row.value}</Text>
              )}
            </View>

            <View
              style={{
                height: 8,
                borderRadius: 4,
                backgroundColor: colors.cardMuted,
                overflow: 'hidden',
              }}
            >
              <View
                style={{
                  width,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: colors.chartWasted,
                }}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}
