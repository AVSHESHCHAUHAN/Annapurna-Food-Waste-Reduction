import React, { useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../../theme/ThemeProvider';
import { Screen } from '../../../components/ui/Screen';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useAuthStore } from '../../../store/authStore';
import { useInventoryStore } from '../../../store/inventoryStore';
import { useInventory } from '../../../hooks/useInventory';
import { matchRecipes } from '../../../utils/recipeMatch';
import { RECIPES } from '../../../constants/recipes';
import { freshnessOf } from '../../../utils/dates';

export default function RecipeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, typography, radius } = useTheme();
  const user = useAuthStore((s) => s.user);
  const { items, loading } = useInventory();
  const markConsumed = useInventoryStore((s) => s.markConsumed);

  const [cooking, setCooking] = useState(false);
  const [cooked, setCooked] = useState(false);
  /** Which of the matched items to tick off — the user may not use them all. */
  const [excluded, setExcluded] = useState<Set<string>>(new Set());

  const recipe = useMemo(() => RECIPES.find((r) => r.id === id), [id]);
  const match = useMemo(
    () => matchRecipes(items, RECIPES.length).find((m) => m.recipe.id === id),
    [items, id]
  );

  // Until the inventory is in, every ingredient looks missing and the primary
  // button reads "Nothing ticked" — the screen would say this recipe matches
  // nothing in a kitchen it has not looked at yet.
  if (loading) {
    return (
      <Screen>
        <View style={{ paddingTop: spacing.lg, paddingBottom: spacing.xl }}>
          <BackButton />
        </View>
        <View style={{ gap: spacing.lg }}>
          <Skeleton height={64} radius={radius.lg} />
          <Skeleton height={120} radius={radius.lg} />
          <Skeleton height={160} radius={radius.lg} />
        </View>
      </Screen>
    );
  }

  if (!recipe) {
    return (
      <Screen>
        <View style={{ paddingTop: spacing.lg }}>
          <BackButton />
        </View>
        <EmptyState
          icon="help-circle-outline"
          title="Recipe not found"
          message="That recipe is no longer available."
          actionLabel="Back to Annapurna AI"
          onAction={() => router.replace('/ai')}
        />
      </Screen>
    );
  }

  const uses = match?.uses ?? [];
  const missing = match?.missing ?? [];
  const toConsume = uses.filter((i) => !excluded.has(i.id));

  function toggle(itemId: string) {
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }

  async function cookThis() {
    if (!user || toConsume.length === 0) return;
    setCooking(true);
    for (const item of toConsume) {
      await markConsumed(user.id, item.id);
    }
    setCooking(false);
    setCooked(true);
  }

  return (
    <Screen scroll>
      <View style={{ paddingTop: spacing.lg, paddingBottom: spacing.xl }}>
        <BackButton />
      </View>

      <Text style={[typography.h1, { color: colors.text }]}>{recipe.name}</Text>
      <Text style={[typography.body, { color: colors.textSecondary, marginTop: spacing.xs, lineHeight: 21 }]}>
        {recipe.description}
      </Text>

      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg }}>
        <Meta icon="time-outline" label={`${recipe.timeMinutes} min`} />
        <Meta icon="people-outline" label={`Serves ${recipe.servings}`} />
        {uses.length > 0 && <Meta icon="basket-outline" label={`Uses ${uses.length} of yours`} />}
      </View>

      {cooked ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            backgroundColor: colors.successSoft,
            borderRadius: radius.lg,
            padding: spacing.lg,
            marginTop: spacing.xl,
          }}
        >
          <Ionicons name="checkmark-circle" size={22} color={colors.success} />
          <Text style={[typography.body, { color: colors.success, flex: 1 }]}>
            Ticked off your inventory. That food got eaten instead of thrown away.
          </Text>
        </View>
      ) : null}

      {/* From your kitchen */}
      {uses.length > 0 && (
        <View style={{ marginTop: spacing['2xl'], gap: spacing.md }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>FROM YOUR KITCHEN</Text>
          <View
            style={{
              backgroundColor: colors.card,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              overflow: 'hidden',
            }}
          >
            {uses.map((item, i) => {
              const included = !excluded.has(item.id);
              const pressing = freshnessOf(item.expiryDate) !== 'fresh';
              return (
                <Pressable
                  key={item.id}
                  onPress={() => !cooked && toggle(item.id)}
                  disabled={cooked}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: included }}
                  accessibilityLabel={`Use ${item.name} in this recipe`}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    paddingVertical: spacing.lg,
                    paddingHorizontal: spacing.lg,
                    borderTopWidth: i === 0 ? 0 : 1,
                    borderTopColor: colors.border,
                    opacity: pressed ? 0.75 : 1,
                  })}
                >
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 6,
                      borderWidth: 2,
                      borderColor: included ? colors.primary : colors.border,
                      backgroundColor: included ? colors.primary : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {included && <Ionicons name="checkmark" size={14} color={colors.textOnPrimary} />}
                  </View>
                  <Text style={[typography.body, { color: colors.text, flex: 1 }]}>{item.name}</Text>
                  {pressing && (
                    <Text style={[typography.tiny, { color: colors.warning, fontWeight: '600' }]}>
                      Needs using
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {/* You'll also need */}
      {missing.length > 0 && (
        <View style={{ marginTop: spacing.xl, gap: spacing.md }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>YOU'LL ALSO NEED</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {missing.map((ingredient) => (
              <View
                key={ingredient.label}
                style={{
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderStyle: 'dashed',
                  borderRadius: radius.pill,
                  paddingVertical: 6,
                  paddingHorizontal: 13,
                }}
              >
                <Text style={[typography.caption, { color: colors.textSecondary }]}>
                  {ingredient.label}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Method */}
      <View style={{ marginTop: spacing['2xl'], gap: spacing.md }}>
        <Text style={[typography.caption, { color: colors.textSecondary }]}>METHOD</Text>
        <View style={{ gap: spacing.lg }}>
          {recipe.steps.map((step, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: spacing.md }}>
              <View
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: colors.primarySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={[typography.caption, { color: colors.primaryDark, fontWeight: '700' }]}>
                  {i + 1}
                </Text>
              </View>
              <Text style={[typography.body, { color: colors.text, flex: 1, lineHeight: 22 }]}>
                {step}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={{ marginTop: spacing['2xl'], gap: spacing.md }}>
        {cooked ? (
          <Button
            label="Back to Annapurna AI"
            onPress={() => router.replace('/ai')}
            size="lg"
            fullWidth
            variant="secondary"
          />
        ) : (
          <>
            <Button
              label={
                toConsume.length === 0
                  ? 'Nothing ticked'
                  : `Cooked it — tick off ${toConsume.length} ${toConsume.length === 1 ? 'item' : 'items'}`
              }
              onPress={cookThis}
              disabled={toConsume.length === 0}
              loading={cooking}
              size="lg"
              fullWidth
              icon="checkmark-done"
            />
            <Text style={[typography.caption, { color: colors.textSecondary, textAlign: 'center' }]}>
              Marks these as used in your inventory. Untick anything you did not finish.
            </Text>
          </>
        )}
      </View>
    </Screen>
  );
}

function Meta({ icon, label }: { icon: keyof typeof Ionicons.glyphMap; label: string }) {
  const { colors, radius, typography } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: colors.cardMuted,
        borderRadius: radius.pill,
        paddingVertical: 6,
        paddingHorizontal: 12,
      }}
    >
      <Ionicons name={icon} size={13} color={colors.textSecondary} />
      <Text style={[typography.caption, { color: colors.textSecondary }]}>{label}</Text>
    </View>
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
