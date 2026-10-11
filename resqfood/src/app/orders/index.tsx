import React, { useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/ui/Screen';
import { EmptyState } from '../../components/ui/EmptyState';
import { Banner } from '../../components/ui/Banner';
import { Skeleton } from '../../components/ui/Skeleton';
import { ClaimCard } from '../../components/marketplace/ClaimCard';
import { useAuthStore } from '../../store/authStore';
import { useMarketplace } from '../../hooks/useMarketplace';
import {
  useMarketplaceStore,
  myRequests,
  incomingRequests,
  marketplaceImpact,
} from '../../store/marketplaceStore';
import type { ClaimStatus } from '../../types';

/**
 * Request tracking, both sides on one screen.
 *
 * A business is usually both a giver and a taker, so splitting this into two
 * screens would mean checking two places for the same kind of thing. The tab
 * only appears when there is actually a second side to show.
 */
export default function OrdersScreen() {
  const { colors, spacing, typography, radius } = useTheme();
  const user = useAuthStore((s) => s.user);
  const { claims, loading, error } = useMarketplace();
  const setClaimStatus = useMarketplaceStore((s) => s.setClaimStatus);
  const clearError = useMarketplaceStore((s) => s.clearError);

  // Null until the user picks one, so the sensible default can depend on
  // data that has not arrived yet without overriding a deliberate choice.
  const [picked, setPicked] = useState<'mine' | 'incoming' | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const mine = useMemo(() => (user ? myRequests(claims, user.id) : []), [claims, user]);
  const incoming = useMemo(() => (user ? incomingRequests(claims, user.id) : []), [claims, user]);
  const impact = useMemo(() => (user ? marketplaceImpact(claims, user.id) : null), [claims, user]);

  // Businesses are the only accounts that receive requests; everyone else
  // gets a single list with no pointless tab bar above it.
  const showTabs = incoming.length > 0;

  // Open on whichever side is actually waiting on you. Landing a business on
  // an empty "You asked" tab while a request sits unanswered behind the other
  // one is how requests get missed.
  const defaultTab: 'mine' | 'incoming' =
    incoming.some((c) => c.status === 'pending') || mine.length === 0 ? 'incoming' : 'mine';
  const active = showTabs ? (picked ?? defaultTab) : 'mine';
  const list = active === 'mine' ? mine : incoming;
  const waiting = incoming.filter((c) => c.status === 'pending').length;

  async function act(claimId: string, status: ClaimStatus) {
    if (!user) return;
    setBusyId(claimId);
    await setClaimStatus(user.id, claimId, status);
    setBusyId(null);
  }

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
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/discover'))}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{ width: 40, height: 40, justifyContent: 'center' }}
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[typography.h2, { color: colors.text }]}>Requests</Text>
          <Text style={[typography.caption, { color: colors.textSecondary }]} numberOfLines={2}>
            {waiting > 0
              ? `${waiting} waiting on you`
              : showTabs
                ? 'What you asked for, and what was asked of you'
                : 'What you have reserved and claimed'}
          </Text>
        </View>
      </View>

      {error && (
        <View style={{ marginBottom: spacing.lg }}>
          <Banner tone="error" message={error} onDismiss={clearError} />
        </View>
      )}

      {/* What actually got rescued — only shown once something has */}
      {impact && impact.received + impact.given > 0 && (
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: colors.card,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: colors.border,
            paddingVertical: spacing.lg,
            marginBottom: spacing.lg,
          }}
        >
          <Cell value={String(impact.received)} label="Collected" />
          <View style={{ width: 1, backgroundColor: colors.border }} />
          <Cell value={String(impact.given)} label="Given out" />
          <View style={{ width: 1, backgroundColor: colors.border }} />
          <Cell value={String(impact.portions)} label="Portions" />
        </View>
      )}

      {showTabs && (
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: colors.cardMuted,
            borderRadius: radius.md,
            padding: 3,
            marginBottom: spacing.lg,
          }}
        >
          {([
            { key: 'mine' as const, label: 'You asked', count: mine.length },
            { key: 'incoming' as const, label: 'Asked of you', count: incoming.length },
          ]).map((t) => {
            const on = active === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setPicked(t.key)}
                accessibilityRole="button"
                accessibilityLabel={`${t.label}, ${t.count}`}
                accessibilityState={{ selected: on }}
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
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
                  {t.label}
                </Text>
                <Text style={[typography.tiny, { color: colors.textSecondary }]}>{t.count}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {loading ? (
        <View style={{ gap: spacing.md }}>
          {[0, 1].map((i) => (
            <Skeleton key={i} height={150} radius={radius.lg} />
          ))}
        </View>
      ) : list.length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title={active === 'mine' ? 'Nothing requested yet' : 'No requests yet'}
          message={
            active === 'mine'
              ? 'When you reserve or claim surplus food, it shows up here with its collection window.'
              : 'When someone requests food you listed, it appears here for you to confirm.'
          }
          actionLabel={active === 'mine' ? 'Find food nearby' : undefined}
          onAction={active === 'mine' ? () => router.replace('/(tabs)/discover') : undefined}
        />
      ) : (
        <View style={{ gap: spacing.md, paddingBottom: spacing['2xl'] }}>
          {list.map((claim) => (
            <ClaimCard
              key={claim.id}
              claim={claim}
              side={active}
              busy={busyId === claim.id}
              onAct={(status) => act(claim.id, status)}
              onOpenListing={() => router.push(`/listing/${claim.listingId}`)}
            />
          ))}
        </View>
      )}
    </Screen>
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
