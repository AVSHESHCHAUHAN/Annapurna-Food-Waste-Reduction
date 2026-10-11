import React, { useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/ui/Screen';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { LoadFailed } from '../../components/ui/LoadFailed';
import { WeeklyBars } from '../../components/charts/WeeklyBars';
import { CategoryBars } from '../../components/charts/CategoryBars';
import { useAuthStore } from '../../store/authStore';
import { useInventory } from '../../hooks/useInventory';
import { useInventoryStore } from '../../store/inventoryStore';
import { useMarketplace } from '../../hooks/useMarketplace';
import { marketplaceImpact } from '../../store/marketplaceStore';
import {
  PERIODS,
  byWeek,
  currentStreak,
  totals,
  wasteByCategory,
  withinPeriod,
  worstOffender,
  type Period,
} from '../../utils/analytics';

export default function ImpactScreen() {
  const { colors, spacing, typography, radius } = useTheme();
  const user = useAuthStore((s) => s.user);
  const { loading, error, refresh } = useInventory();
  const events = useInventoryStore((s) => s.events);
  const { claims } = useMarketplace();

  const [period, setPeriod] = useState<Period>('month');

  const scoped = useMemo(() => withinPeriod(events, period), [events, period]);
  const figures = useMemo(() => totals(scoped), [scoped]);
  const weeks = useMemo(() => byWeek(events, 4), [events]);
  const categories = useMemo(() => wasteByCategory(scoped), [scoped]);
  const streak = useMemo(() => currentStreak(events), [events]);
  const worst = useMemo(() => worstOffender(scoped), [scoped]);
  const market = useMemo(() => (user ? marketplaceImpact(claims, user.id) : null), [claims, user]);

  const hasHistory = figures.saved + figures.wasted > 0;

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
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{ width: 40, height: 40, justifyContent: 'center' }}
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[typography.h2, { color: colors.text }]}>Your impact</Text>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            Only what you recorded — nothing estimated
          </Text>
        </View>
      </View>

      {loading ? (
        <View style={{ gap: spacing.lg }}>
          <Skeleton height={140} radius={radius.lg} />
          <Skeleton height={200} radius={radius.lg} />
          <Skeleton height={160} radius={radius.lg} />
        </View>
      ) : error ? (
        // "Nothing to show yet" would tell someone with months of history
        // that they have none.
        <LoadFailed message={error} onRetry={refresh} subject="your history" />
      ) : !hasHistory ? (
        <EmptyState
          icon="stats-chart-outline"
          title="Nothing to show yet"
          message="Mark food as used when you get through it, and log what you throw out. Once there is a week of that, this screen tells you where your money is actually going."
          actionLabel="Go to My Food"
          onAction={() => router.replace('/(tabs)/food')}
        />
      ) : (
        <View style={{ gap: spacing['2xl'], paddingBottom: spacing['2xl'] }}>
          {/* Period */}
          <View
            style={{
              flexDirection: 'row',
              backgroundColor: colors.cardMuted,
              borderRadius: radius.md,
              padding: 3,
            }}
          >
            {PERIODS.map((p) => {
              const on = p.key === period;
              return (
                <Pressable
                  key={p.key}
                  onPress={() => setPeriod(p.key)}
                  accessibilityRole="button"
                  accessibilityLabel={p.label}
                  accessibilityState={{ selected: on }}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    paddingVertical: 9,
                    borderRadius: radius.sm,
                    backgroundColor: on ? colors.card : 'transparent',
                  }}
                >
                  <Text
                    style={[
                      typography.caption,
                      { color: on ? colors.text : colors.textSecondary, fontWeight: on ? '700' : '600' },
                    ]}
                  >
                    {p.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Rescue rate — a single headline, so a number and a bar, not a chart */}
          <View
            style={{
              backgroundColor: colors.card,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.xl,
              gap: spacing.md,
            }}
          >
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              FOOD YOU GOT THROUGH
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
              <Text style={{ fontSize: 44, fontWeight: '800', color: colors.text, lineHeight: 50 }}>
                {figures.rescueRate === null ? '—' : `${Math.round(figures.rescueRate * 100)}%`}
              </Text>
              <Text style={[typography.body, { color: colors.textSecondary }]}>
                of {figures.saved + figures.wasted} items
              </Text>
            </View>

            <View
              style={{
                flexDirection: 'row',
                height: 10,
                borderRadius: 5,
                overflow: 'hidden',
                backgroundColor: colors.cardMuted,
                gap: 2,
              }}
            >
              {figures.saved > 0 && (
                <View style={{ flex: figures.saved, backgroundColor: colors.chartSaved }} />
              )}
              {figures.wasted > 0 && (
                <View style={{ flex: figures.wasted, backgroundColor: colors.chartWasted }} />
              )}
            </View>

            <View style={{ flexDirection: 'row', gap: spacing.lg }}>
              <Legend color={colors.chartSaved} icon="checkmark-done" label={`${figures.saved} used`} />
              <Legend color={colors.chartWasted} icon="trash" label={`${figures.wasted} thrown`} />
            </View>
          </View>

          {/* Money */}
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Stat
              label="Value used"
              value={figures.savedValue > 0 ? `₹${figures.savedValue}` : '—'}
              hint="Food you paid for and ate"
            />
            <Stat
              label="Value binned"
              value={figures.wastedValue > 0 ? `₹${figures.wastedValue}` : '—'}
              hint="What went in the bin"
              tone="bad"
            />
          </View>

          {/* Weekly trend */}
          <View style={{ gap: spacing.md }}>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>LAST FOUR WEEKS</Text>
            <View
              style={{
                backgroundColor: colors.card,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.border,
                padding: spacing.lg,
              }}
            >
              <WeeklyBars data={weeks} />
            </View>
          </View>

          {/* Where the waste is */}
          {categories.length > 0 && (
            <View style={{ gap: spacing.md }}>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                WHAT YOU THROW OUT MOST
              </Text>
              <View
                style={{
                  backgroundColor: colors.card,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  padding: spacing.lg,
                }}
              >
                <CategoryBars data={categories} />
              </View>
              {worst && (
                <Text style={[typography.caption, { color: colors.textSecondary, lineHeight: 19 }]}>
                  {worst.name} has gone in the bin {worst.count} times. Buying it in smaller amounts
                  would probably cost less than replacing it.
                </Text>
              )}
            </View>
          )}

          {/* Streak — stated plainly, with no pressure attached */}
          {streak > 0 && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                backgroundColor: colors.primarySoft,
                borderRadius: radius.lg,
                padding: spacing.lg,
              }}
            >
              <Ionicons name="flame-outline" size={20} color={colors.primaryDark} />
              <Text style={[typography.body, { color: colors.primaryDark, flex: 1 }]}>
                {streak} {streak === 1 ? 'day' : 'days'} running with food used and nothing thrown
                away.
              </Text>
            </View>
          )}

          {/* Marketplace side, only once it has happened */}
          {market && market.received + market.given > 0 && (
            <View style={{ gap: spacing.md }}>
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                THROUGH THE MARKETPLACE
              </Text>
              <View
                style={{
                  flexDirection: 'row',
                  backgroundColor: colors.card,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  paddingVertical: spacing.xl,
                }}
              >
                <Cell value={String(market.received)} label="Collected" />
                <View style={{ width: 1, backgroundColor: colors.border }} />
                <Cell value={String(market.given)} label="Given out" />
                <View style={{ width: 1, backgroundColor: colors.border }} />
                <Cell value={String(market.portions)} label="Portions" />
              </View>
            </View>
          )}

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
              These figures count only food you marked used or logged as thrown away, and only where
              you recorded a price. No carbon estimates, no averages, no guesses.
            </Text>
          </View>
        </View>
      )}
    </Screen>
  );
}

function Legend({ color, icon, label }: { color: string; icon: keyof typeof Ionicons.glyphMap; label: string }) {
  const { colors, typography } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
      <Ionicons name={icon} size={12} color={colors.textSecondary} />
      <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '600' }]}>
        {label}
      </Text>
    </View>
  );
}

function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone?: 'bad';
}) {
  const { colors, spacing, typography, radius } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.card,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.lg,
        gap: 4,
      }}
    >
      <Text style={[typography.caption, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[typography.h2, { color: tone === 'bad' ? colors.chartWasted : colors.text }]}>
        {value}
      </Text>
      <Text style={[typography.tiny, { color: colors.textSecondary, lineHeight: 15 }]}>{hint}</Text>
    </View>
  );
}

function Cell({ value, label }: { value: string; label: string }) {
  const { colors, typography } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 3 }}>
      <Text style={[typography.h2, { color: colors.text }]}>{value}</Text>
      <Text style={[typography.tiny, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}
