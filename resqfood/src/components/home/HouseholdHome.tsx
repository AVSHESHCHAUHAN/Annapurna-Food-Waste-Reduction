import React, { useMemo } from 'react';
import { View, Text, Pressable, ScrollView, RefreshControl } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuthStore } from '../../store/authStore';
import { useInventory } from '../../hooks/useInventory';
import { useNotifications } from '../../hooks/useNotifications';
import {
  needsAttention,
  inventoryCounts,
  impactFrom,
  statusOf,
} from '../../store/inventoryStore';
import { Skeleton } from '../../components/ui/Skeleton';
import { Banner } from '../../components/ui/Banner';
import { CATEGORIES } from '../../constants/categories';
import { greetingFor, expiryLabel } from '../../utils/dates';

type IconName = keyof typeof Ionicons.glyphMap;

/**
 * Home for a household.
 *
 * The job here is the fridge: what needs eating, what is in it, what got
 * saved. A restaurant and an NGO have their own versions — see the siblings
 * in this folder.
 */

export function HouseholdHome() {
  const { colors, spacing, typography, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);
  const { items, loading, refreshing, error, refresh } = useInventory();

  const { unreadCount } = useNotifications();

  const attention = useMemo(() => needsAttention(items), [items]);
  const counts = useMemo(() => inventoryCounts(items), [items]);
  const impact = useMemo(() => impactFrom(items), [items]);

  const firstName = user?.name.split(' ')[0] ?? '';

  const quickActions: { icon: IconName; label: string; onPress: () => void; primary?: boolean }[] = [
    { icon: 'scan-outline', label: 'Scan', onPress: () => router.push('/(tabs)/scan') },
    { icon: 'add-circle-outline', label: 'Add', onPress: () => router.push('/food/add'), primary: true },
    { icon: 'sparkles-outline', label: 'Ask AI', onPress: () => router.push('/ai') },
    { icon: 'compass-outline', label: 'Discover', onPress: () => router.push('/(tabs)/discover') },
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.lg,
        paddingHorizontal: spacing['2xl'],
        paddingBottom: spacing['4xl'],
        gap: spacing.xl,
      }}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.primary}
        />
      }
    >
      {/* Greeting */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.h1, { color: colors.text }]}>
            {greetingFor()}{firstName ? `, ${firstName}` : ''}
          </Text>
          <Text style={[typography.body, { color: colors.textSecondary, marginTop: 2 }]}>
            Let's save some food today.
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Pressable
            onPress={() => router.push('/notifications')}
            accessibilityRole="button"
            accessibilityLabel={
              unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'
            }
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Ionicons name="notifications-outline" size={23} color={colors.text} />
            {unreadCount > 0 && (
              <View
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 6,
                  minWidth: 17,
                  height: 17,
                  paddingHorizontal: 4,
                  borderRadius: 9,
                  backgroundColor: colors.badge,
                  borderWidth: 2,
                  borderColor: colors.background,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontSize: 9, fontWeight: '700', color: colors.textOnBadge }}>
                  {unreadCount > 9 ? '9+' : unreadCount}
                </Text>
              </View>
            )}
          </Pressable>

          <Pressable
            onPress={() => router.push('/(tabs)/profile')}
            accessibilityRole="button"
            accessibilityLabel="Open profile"
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.textOnPrimary }}>
              {firstName.slice(0, 1).toUpperCase() || '?'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Expiry alert — the single most important thing on this screen */}
      {loading ? (
        <Skeleton height={132} radius={radius.lg} />
      ) : error ? (
        // The green "nothing needs using" card below would be a lie here.
        <Banner tone="error" message={error} />
      ) : attention.length > 0 ? (
        <Pressable
          onPress={() => router.push('/food/expiring')}
          accessibilityRole="button"
          accessibilityLabel={`${attention.length} items need using. See what to do with them.`}
          style={({ pressed }) => ({
            backgroundColor: colors.card,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: colors.warning,
            overflow: 'hidden',
            opacity: pressed ? 0.9 : 1,
          })}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              backgroundColor: colors.warningSoft,
              paddingVertical: spacing.md,
              paddingHorizontal: spacing.lg,
            }}
          >
            <Ionicons name="alert-circle" size={17} color={colors.warning} />
            <Text style={[typography.bodyStrong, { color: colors.warning, flex: 1 }]}>
              {attention.length} {attention.length === 1 ? 'item needs' : 'items need'} using
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.warning} />
          </View>

          <View style={{ padding: spacing.lg, gap: spacing.md }}>
            {attention.slice(0, 3).map((item) => {
              const cat = CATEGORIES[item.category];
              const st = statusOf(item);
              return (
                <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: radius.sm,
                      backgroundColor: cat.tint,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name={cat.icon} size={16} color={cat.color} />
                  </View>
                  <Text style={[typography.body, { color: colors.text, flex: 1 }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: st === 'expired' ? colors.danger : colors.warning, fontWeight: '600' },
                    ]}
                  >
                    {expiryLabel(item.expiryDate)}
                  </Text>
                </View>
              );
            })}
            {attention.length > 3 && (
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                and {attention.length - 3} more
              </Text>
            )}
          </View>
        </Pressable>
      ) : (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            backgroundColor: colors.successSoft,
            borderRadius: radius.lg,
            padding: spacing.lg,
          }}
        >
          <Ionicons name="checkmark-circle" size={22} color={colors.success} />
          <Text style={[typography.body, { color: colors.success, flex: 1 }]}>
            {counts.total === 0
              ? 'Nothing tracked yet. Add what is in your kitchen to get started.'
              : 'Nothing needs using urgently. Nice work.'}
          </Text>
        </View>
      )}

      {/* Quick actions */}
      <View style={{ gap: spacing.md }}>
        <Text style={[typography.caption, { color: colors.textSecondary }]}>QUICK ACTIONS</Text>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          {quickActions.map((action) => (
            <Pressable
              key={action.label}
              onPress={action.onPress}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              style={({ pressed }) => ({
                flex: 1,
                alignItems: 'center',
                gap: 7,
                paddingVertical: spacing.lg,
                borderRadius: radius.lg,
                backgroundColor: action.primary ? colors.primary : colors.card,
                borderWidth: 1,
                borderColor: action.primary ? colors.primary : colors.border,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Ionicons
                name={action.icon}
                size={22}
                color={action.primary ? colors.textOnPrimary : colors.primary}
              />
              <Text
                style={[
                  typography.caption,
                  { color: action.primary ? colors.textOnPrimary : colors.text, fontWeight: '600' },
                ]}
              >
                {action.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Inventory summary — real counts */}
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>YOUR KITCHEN</Text>
          <Pressable
            onPress={() => router.push('/(tabs)/food')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="View all your food"
          >
            <Text style={[typography.caption, { color: colors.primary, fontWeight: '600' }]}>
              View all
            </Text>
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          {[
            { label: 'Fresh', value: counts.fresh, color: colors.success },
            { label: 'Use soon', value: counts.expiring, color: colors.warning },
            { label: 'Past date', value: counts.expired, color: colors.danger },
          ].map((stat) => (
            <View
              key={stat.label}
              style={{
                flex: 1,
                backgroundColor: colors.card,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.border,
                paddingVertical: spacing.lg,
                alignItems: 'center',
                gap: 3,
              }}
            >
              {loading ? (
                <Skeleton width={28} height={22} />
              ) : (
                // A zero here would say the kitchen is empty when the load
                // simply failed.
                <Text style={[typography.h2, { color: error ? colors.textSecondary : stat.color }]}>
                  {error ? '—' : stat.value}
                </Text>
              )}
              <Text style={[typography.tiny, { color: colors.textSecondary }]}>{stat.label}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Annapurna AI — reads the real inventory */}
      <Pressable
        onPress={() =>
          router.push({
            pathname: '/ai',
            params: attention.length > 0 ? { q: 'What can I cook right now?' } : {},
          })
        }
        accessibilityRole="button"
        accessibilityLabel="Ask Annapurna AI what to cook"
        style={({ pressed }) => ({
          backgroundColor: colors.card,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.border,
          padding: spacing.lg,
          gap: spacing.md,
          opacity: pressed ? 0.9 : 1,
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="sparkles" size={17} color={colors.primary} />
          <Text style={[typography.bodyStrong, { color: colors.text, flex: 1 }]}>Annapurna AI</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
        </View>
        <Text style={[typography.body, { color: colors.textSecondary, lineHeight: 21 }]}>
          {attention.length > 0
            ? `You have ${attention
                .slice(0, 2)
                .map((i) => i.name.toLowerCase())
                .join(' and ')} to use soon. Want something to cook with ${attention.length === 1 ? 'it' : 'them'}?`
            : 'Ask me what to cook — I work from what is actually in your kitchen.'}
        </Text>
      </Pressable>

      {/* Impact — only from what the user recorded */}
      <View style={{ gap: spacing.md }}>
        <Text style={[typography.caption, { color: colors.textSecondary }]}>YOUR IMPACT</Text>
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
          <ImpactCell
            value={impact.itemsSaved === 0 ? '—' : String(impact.itemsSaved)}
            label="Items used"
            loading={loading}
          />
          <View style={{ width: 1, backgroundColor: colors.border }} />
          <ImpactCell
            value={impact.moneySaved === 0 ? '—' : `₹${impact.moneySaved}`}
            label="Value used"
            loading={loading}
          />
          <View style={{ width: 1, backgroundColor: colors.border }} />
          <ImpactCell
            value={impact.tracked === 0 ? '—' : String(impact.tracked)}
            label="Tracked"
            loading={loading}
          />
        </View>
        <Text style={[typography.tiny, { color: colors.textSecondary }]}>
          Counted from items you marked as used. Nothing here is estimated.
        </Text>
      </View>
    </ScrollView>
  );
}

function ImpactCell({
  value,
  label,
  loading,
}: {
  value: string;
  label: string;
  loading?: boolean;
}) {
  const { colors, typography } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 4 }}>
      {loading ? (
        <Skeleton width={30} height={22} />
      ) : (
        <Text style={[typography.h2, { color: colors.text }]}>{value}</Text>
      )}
      <Text style={[typography.tiny, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}
