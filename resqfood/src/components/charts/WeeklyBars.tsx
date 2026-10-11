import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import type { WeekBucket } from '../../utils/analytics';

/**
 * Used vs thrown away, by week.
 *
 * Two series, so there is always a legend, and because the two colours sit
 * close together under red-green colour blindness every bar also carries its
 * own number and an icon in the legend. Identity is never left to colour
 * alone here.
 *
 * Drawn with plain views rather than a charting library: four pairs of bars
 * do not justify a dependency, and this renders identically on Android, iOS
 * and the web with no native module.
 */
export function WeeklyBars({ data }: { data: WeekBucket[] }) {
  const { colors, spacing, typography } = useTheme();

  const peak = Math.max(1, ...data.flatMap((d) => [d.saved, d.wasted]));
  const PLOT_HEIGHT = 108;

  const series = [
    { key: 'saved' as const, label: 'Used', color: colors.chartSaved, icon: 'checkmark-done' as const },
    { key: 'wasted' as const, label: 'Thrown away', color: colors.chartWasted, icon: 'trash' as const },
  ];

  return (
    <View style={{ gap: spacing.lg }}>
      {/* Legend — always present, because there is more than one series */}
      <View style={{ flexDirection: 'row', gap: spacing.lg }}>
        {series.map((s) => (
          <View key={s.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: s.color }} />
            <Ionicons name={s.icon} size={12} color={colors.textSecondary} />
            {/* Label in text ink, not the series colour. */}
            <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '600' }]}>
              {s.label}
            </Text>
          </View>
        ))}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}>
        {data.map((week) => {
          const empty = week.saved === 0 && week.wasted === 0;
          return (
            <View
              key={week.key}
              accessible
              accessibilityRole="text"
              accessibilityLabel={`${week.label}: ${week.saved} used, ${week.wasted} thrown away`}
              style={{ flex: 1, alignItems: 'center', gap: 6 }}
            >
              <View
                style={{
                  height: PLOT_HEIGHT,
                  flexDirection: 'row',
                  alignItems: 'flex-end',
                  justifyContent: 'center',
                  // A 2px surface gap between adjacent bars.
                  gap: 2,
                }}
              >
                {series.map((s) => {
                  const value = week[s.key];
                  // Zero draws a baseline tick, not a full-height bar, so an
                  // empty week is visibly empty rather than ambiguous.
                  const height = value === 0 ? 2 : Math.max(6, (value / peak) * PLOT_HEIGHT);
                  return (
                    <View key={s.key} style={{ alignItems: 'center', gap: 3 }}>
                      {value > 0 && (
                        <Text style={[typography.tiny, { color: colors.textSecondary, fontWeight: '700' }]}>
                          {value}
                        </Text>
                      )}
                      <View
                        style={{
                          width: 16,
                          height,
                          // Rounded at the data end only, anchored to the baseline.
                          borderTopLeftRadius: 4,
                          borderTopRightRadius: 4,
                          backgroundColor: value === 0 ? colors.border : s.color,
                        }}
                      />
                    </View>
                  );
                })}
              </View>

              {/* Recessive baseline */}
              <View style={{ height: 1, alignSelf: 'stretch', backgroundColor: colors.border }} />

              <Text
                style={[
                  typography.tiny,
                  {
                    color: empty ? colors.textSecondary : colors.text,
                    textAlign: 'center',
                    fontWeight: week.key === 'w0' ? '700' : '400',
                  },
                ]}
                numberOfLines={2}
              >
                {week.label}
              </Text>
            </View>
          );
        })}
      </View>

      <Text style={[typography.tiny, { color: colors.textSecondary, lineHeight: 16 }]}>
        Counted from what you marked used or logged as thrown away. Items you simply deleted are
        counted as neither.
      </Text>

    </View>
  );
}
