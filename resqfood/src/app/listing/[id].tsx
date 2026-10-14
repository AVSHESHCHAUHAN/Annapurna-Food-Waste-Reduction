import React, { useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/ui/Screen';
import { Button } from '../../components/ui/Button';
import { Banner } from '../../components/ui/Banner';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';
import { useAuthStore } from '../../store/authStore';
import { useMarketplace } from '../../hooks/useMarketplace';
import { useMarketplaceStore, savingPercent, isAvailable } from '../../store/marketplaceStore';
import { CATEGORIES } from '../../constants/categories';
import { DISCOVER_CONFIG, FULFILMENT, LISTING_KINDS } from '../../constants/marketplace';
import { collectionWindow, windowClosed, formatDate } from '../../utils/dates';
import { distanceKm, formatDistance } from '../../utils/geo';
import { quantityLabel, unitSingular } from '../../utils/units';

export default function ListingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, typography, radius } = useTheme();
  const user = useAuthStore((s) => s.user);
  const { listings, claims, location, loading, error } = useMarketplace();
  const claimAction = useMarketplaceStore((s) => s.claim);
  const clearError = useMarketplaceStore((s) => s.clearError);

  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const listing = useMemo(() => listings.find((l) => l.id === id), [listings, id]);
  const existingClaim = useMemo(
    () => claims.find((c) => c.listingId === id && c.claimantId === user?.id && c.status !== 'cancelled'),
    [claims, id, user]
  );

  if (loading && !listing) {
    return (
      <Screen>
        <View style={{ paddingTop: spacing.lg, paddingBottom: spacing.xl }}>
          <BackButton />
        </View>
        <View style={{ gap: spacing.lg }}>
          <Skeleton height={96} radius={radius.lg} />
          <Skeleton height={140} radius={radius.lg} />
          <Skeleton height={120} radius={radius.lg} />
        </View>
      </Screen>
    );
  }

  if (!listing) {
    return (
      <Screen>
        <View style={{ paddingTop: spacing.lg }}>
          <BackButton />
        </View>
        <EmptyState
          icon="help-circle-outline"
          title="Listing not available"
          message="This listing has been taken down or already collected. Surplus food moves fast."
          actionLabel="Back to Discover"
          onAction={() => router.replace('/(tabs)/discover')}
        />
      </Screen>
    );
  }

  const category = CATEGORIES[listing.category];
  const kind = LISTING_KINDS[listing.kind];
  const fulfilment = FULFILMENT[listing.fulfilment];
  const isDonation = listing.kind === 'donation';
  const discount = savingPercent(listing);
  const away = distanceKm(location, listing.location);
  const closed = windowClosed(listing.availableUntil);
  const isOwn = listing.ownerId === user?.id;
  const available = isAvailable(listing);
  const verb = DISCOVER_CONFIG[user?.accountType ?? 'consumer'].claimVerb;
  const total = listing.price * quantity;

  async function onClaim() {
    if (!user || !listing) return;
    setBusy(true);
    const claim = await claimAction(user, listing.id, quantity);
    setBusy(false);
    if (claim) setDone(true);
  }

  if (done) {
    return (
      <Screen scroll>
        <View style={{ paddingTop: spacing.lg }}>
          <BackButton />
        </View>
        <View style={{ alignItems: 'center', paddingTop: spacing['4xl'], gap: spacing.lg }}>
          <View
            style={{
              width: 80,
              height: 80,
              borderRadius: 40,
              backgroundColor: colors.primarySoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="checkmark-circle" size={42} color={colors.primary} />
          </View>
          <Text style={[typography.h2, { color: colors.text, textAlign: 'center' }]}>
            Request sent
          </Text>
          <Text
            style={[
              typography.body,
              { color: colors.textSecondary, textAlign: 'center', lineHeight: 22 },
            ]}
          >
            {listing.ownerName} has to confirm before you collect. Track it under Requests —
            {' '}{collectionWindow(listing.availableUntil).toLowerCase()} to pick it up.
          </Text>
          <View style={{ width: '100%', gap: spacing.md, marginTop: spacing.lg }}>
            <Button
              label="See my requests"
              onPress={() => router.replace('/orders')}
              size="lg"
              fullWidth
              icon="receipt-outline"
            />
            <Button
              label="Keep looking"
              onPress={() => router.replace('/(tabs)/discover')}
              variant="secondary"
              size="lg"
              fullWidth
            />
          </View>
        </View>
      </Screen>
    );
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
            width: 76,
            height: 76,
            borderRadius: radius.lg,
            backgroundColor: category.tint,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={category.icon} size={34} color={category.color} />
        </View>
        <View style={{ flex: 1, gap: 6 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              alignSelf: 'flex-start',
              backgroundColor: isDonation ? colors.primarySoft : colors.cardMuted,
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 6,
            }}
          >
            <Ionicons
              name={kind.icon}
              size={12}
              color={isDonation ? colors.primaryDark : colors.textSecondary}
            />
            <Text
              style={[
                typography.tiny,
                {
                  color: isDonation ? colors.primaryDark : colors.textSecondary,
                  fontWeight: '700',
                },
              ]}
            >
              {kind.label.toUpperCase()}
            </Text>
          </View>
          <Text style={[typography.h1, { color: colors.text }]} numberOfLines={3}>
            {listing.title}
          </Text>
        </View>
      </View>

      {listing.description ? (
        <Text
          style={[typography.body, { color: colors.textSecondary, lineHeight: 22, marginTop: spacing.lg }]}
        >
          {listing.description}
        </Text>
      ) : null}

      {error && (
        <View style={{ marginTop: spacing.lg }}>
          <Banner tone="error" message={error} onDismiss={clearError} />
        </View>
      )}

      {/* Price */}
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
        <View style={{ gap: 4 }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {isDonation ? 'Cost' : `Price per ${unitSingular(listing.unit)}`}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text style={[typography.h1, { color: isDonation ? colors.primary : colors.text }]}>
              {isDonation ? 'Free' : `₹${listing.price}`}
            </Text>
            {listing.originalPrice && !isDonation ? (
              <Text
                style={[
                  typography.body,
                  { color: colors.textSecondary, textDecorationLine: 'line-through' },
                ]}
              >
                ₹{listing.originalPrice}
              </Text>
            ) : null}
          </View>
        </View>
        {discount !== null && (
          <View
            style={{
              backgroundColor: colors.successSoft,
              paddingHorizontal: spacing.md,
              paddingVertical: 6,
              borderRadius: radius.sm,
            }}
          >
            <Text style={[typography.bodyStrong, { color: colors.success }]}>{discount}% off</Text>
          </View>
        )}
      </View>

      {/* Facts */}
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
        <Row icon="storefront-outline" label="Listed by" value={listing.ownerName} first />
        <Row
          icon="location-outline"
          label="Where"
          value={`${listing.area} · ${formatDistance(away)} away`}
        />
        <Row icon={fulfilment.icon} label="Collection" value={fulfilment.label} />
        <Row
          icon="time-outline"
          label="Collect by"
          value={`${formatDate(listing.availableUntil)} · ${collectionWindow(listing.availableUntil)}`}
          tone={closed ? colors.danger : undefined}
        />
        <Row
          icon="cube-outline"
          label="Available"
          value={quantityLabel(listing.remainingQuantity, listing.unit)}
        />
      </View>

      {/* Quantity + action */}
      {isOwn ? (
        <View
          style={{
            flexDirection: 'row',
            gap: spacing.md,
            backgroundColor: colors.cardMuted,
            borderRadius: radius.lg,
            padding: spacing.lg,
            marginTop: spacing.xl,
          }}
        >
          <Ionicons name="information-circle-outline" size={18} color={colors.textSecondary} />
          <Text style={[typography.caption, { color: colors.textSecondary, flex: 1, lineHeight: 19 }]}>
            This is your listing. Requests for it show up under Requests, where you confirm or
            decline them.
          </Text>
        </View>
      ) : existingClaim ? (
        <View
          style={{
            flexDirection: 'row',
            gap: spacing.md,
            backgroundColor: colors.primarySoft,
            borderRadius: radius.lg,
            padding: spacing.lg,
            marginTop: spacing.xl,
          }}
        >
          <Ionicons name="checkmark-circle-outline" size={18} color={colors.primaryDark} />
          <Text style={[typography.caption, { color: colors.primaryDark, flex: 1, lineHeight: 19 }]}>
            You have already requested {quantityLabel(existingClaim.quantity, existingClaim.unit)} of
            this.
            Track it under Requests.
          </Text>
        </View>
      ) : !available ? (
        <View
          style={{
            flexDirection: 'row',
            gap: spacing.md,
            backgroundColor: colors.dangerSoft,
            borderRadius: radius.lg,
            padding: spacing.lg,
            marginTop: spacing.xl,
          }}
        >
          <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
          <Text style={[typography.caption, { color: colors.danger, flex: 1, lineHeight: 19 }]}>
            {closed
              ? 'The collection window for this listing has closed.'
              : 'This one has already gone. Surplus food moves fast — pull to refresh for what is new.'}
          </Text>
        </View>
      ) : (
        <View style={{ gap: spacing.lg, marginTop: spacing['2xl'] }}>
          <View style={{ gap: spacing.md }}>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              HOW MUCH DO YOU WANT?
            </Text>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: colors.card,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.border,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
              }}
            >
              <Stepper
                icon="remove"
                label="One less"
                disabled={quantity <= 1}
                onPress={() => setQuantity((q) => Math.max(1, q - 1))}
              />
              <View style={{ alignItems: 'center' }}>
                <Text style={[typography.h2, { color: colors.text }]}>{quantity}</Text>
                <Text style={[typography.tiny, { color: colors.textSecondary }]}>
                  {quantity === 1 ? unitSingular(listing.unit) : listing.unit}
                </Text>
              </View>
              <Stepper
                icon="add"
                label="One more"
                disabled={quantity >= listing.remainingQuantity}
                onPress={() => setQuantity((q) => Math.min(listing.remainingQuantity, q + 1))}
              />
            </View>
            {quantity === listing.remainingQuantity && listing.remainingQuantity > 1 && (
              <Text style={[typography.caption, { color: colors.textSecondary }]}>
                That is everything they have left.
              </Text>
            )}
          </View>

          {!isDonation && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: spacing.xs,
              }}
            >
              <Text style={[typography.body, { color: colors.textSecondary }]}>
                {quantity} × ₹{listing.price}
              </Text>
              <Text style={[typography.h2, { color: colors.text }]}>₹{total}</Text>
            </View>
          )}

          <Button
            label={
              isDonation ? `${verb} ${quantityLabel(quantity, listing.unit)}` : `${verb} for ₹${total}`
            }
            onPress={onClaim}
            loading={busy}
            size="lg"
            fullWidth
            icon={isDonation ? 'heart' : 'bag-check-outline'}
          />

          <Text
            style={[
              typography.caption,
              { color: colors.textSecondary, textAlign: 'center', lineHeight: 19 },
            ]}
          >
            {isDonation
              ? 'Nothing is charged. The business confirms before you collect.'
              : 'Nothing is charged here — you pay at collection. The business confirms first.'}
          </Text>
        </View>
      )}

      {/* Food safety: the app does not vouch for anyone's kitchen. */}
      <View
        style={{
          flexDirection: 'row',
          gap: spacing.md,
          backgroundColor: colors.cardMuted,
          borderRadius: radius.lg,
          padding: spacing.lg,
          marginTop: spacing['2xl'],
        }}
      >
        <Ionicons name="shield-checkmark-outline" size={18} color={colors.textSecondary} />
        <Text style={[typography.caption, { color: colors.textSecondary, flex: 1, lineHeight: 19 }]}>
          Surplus is described by the business that listed it. Check it when you collect — how it
          was cooked and stored matters more than any label here.
        </Text>
      </View>
    </Screen>
  );
}

function Stepper({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.35 : pressed ? 0.6 : 1,
      })}
    >
      <Ionicons name={icon} size={20} color={colors.text} />
    </Pressable>
  );
}

function BackButton() {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/discover'))}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel="Go back"
      style={{ width: 40, height: 40, justifyContent: 'center' }}
    >
      <Ionicons name="arrow-back" size={22} color={colors.text} />
    </Pressable>
  );
}

function Row({
  icon,
  label,
  value,
  tone,
  first = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  tone?: string;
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
      {/* User-entered values land here — a business name, an area. Without
          a cap, a long one wraps and breaks the row rhythm of the card. */}
      <Text
        style={[
          typography.bodyStrong,
          { color: tone ?? colors.text, flexShrink: 1, textAlign: 'right' },
        ]}
        numberOfLines={2}
      >
        {value}
      </Text>
    </View>
  );
}
