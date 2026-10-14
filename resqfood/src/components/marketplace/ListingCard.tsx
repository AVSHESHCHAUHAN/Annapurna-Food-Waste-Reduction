import React from 'react';
import { View, Text, Pressable, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { CATEGORIES } from '../../constants/categories';
import { LISTING_KINDS, FULFILMENT } from '../../constants/marketplace';
import { savingPercent } from '../../store/marketplaceStore';
import { collectionWindow, windowClosed } from '../../utils/dates';
import { formatDistance } from '../../utils/geo';
import { quantityLabel, unitSingular } from '../../utils/units';
import type { NearbyListing } from '../../types';

/**
 * One listing in a list.
 *
 * A listing shows the photo the business took, when there is one. The seeded
 * demo listings deliberately have none — inventing stock images would make
 * the app look like it has content it does not — so those fall back to the
 * category tile, the same visual language the rest of the app uses.
 */
export function ListingCard({
  listing,
  onPress,
  showOwnerActions = false,
  onRemove,
}: {
  listing: NearbyListing;
  onPress: () => void;
  /**
   * The viewer owns this listing. Distance is dropped as well as the actions
   * changing — "50 m away" is a nonsense thing to tell someone about their
   * own kitchen.
   */
  showOwnerActions?: boolean;
  onRemove?: () => void;
}) {
  const { colors, spacing, typography, radius } = useTheme();

  const category = CATEGORIES[listing.category];
  const kind = LISTING_KINDS[listing.kind];
  const fulfilment = FULFILMENT[listing.fulfilment];
  const isDonation = listing.kind === 'donation';
  const discount = savingPercent(listing);
  const closed = windowClosed(listing.availableUntil);
  const gone = closed || listing.remainingQuantity === 0 || listing.status !== 'active';

  const accent = isDonation ? colors.primary : colors.text;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${listing.title} from ${listing.ownerName}, ${
        isDonation ? 'free to collect' : `₹${listing.price} per ${listing.unit}`
      }${showOwnerActions ? '' : `, ${formatDistance(listing.distanceKm)} away`}`}
      style={({ pressed }) => ({
        backgroundColor: colors.card,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: 'hidden',
        opacity: pressed ? 0.9 : gone ? 0.55 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', gap: spacing.md, padding: spacing.md }}>
        {/* Photo if the business added one, category tile otherwise. */}
        <View
          style={{
            width: 72,
            height: 72,
            borderRadius: radius.md,
            backgroundColor: listing.imageUrl ? colors.cardMuted : category.tint,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {listing.imageUrl ? (
            <Image source={{ uri: listing.imageUrl }} style={{ width: 72, height: 72 }} resizeMode="cover" />
          ) : (
            <Ionicons name={category.icon} size={30} color={category.color} />
          )}
        </View>

        <View style={{ flex: 1, gap: 4 }}>
          {/* Kind + discount */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: isDonation ? colors.primarySoft : colors.cardMuted,
                paddingHorizontal: 7,
                paddingVertical: 3,
                borderRadius: 6,
              }}
            >
              <Ionicons
                name={kind.icon}
                size={11}
                color={isDonation ? colors.primaryDark : colors.textSecondary}
              />
              <Text
                style={[
                  typography.tiny,
                  { color: isDonation ? colors.primaryDark : colors.textSecondary, fontWeight: '700' },
                ]}
              >
                {kind.shortLabel.toUpperCase()}
              </Text>
            </View>

            {discount !== null && (
              <Text style={[typography.tiny, { color: colors.success, fontWeight: '700' }]}>
                {discount}% off
              </Text>
            )}
          </View>

          <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={1}>
            {listing.title}
          </Text>

          <Text style={[typography.caption, { color: colors.textSecondary }]} numberOfLines={1}>
            {listing.ownerName}
          </Text>

          {/* Price / free */}
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <Text style={[typography.bodyStrong, { color: accent }]}>
              {isDonation ? 'Free' : `₹${listing.price}`}
            </Text>
            {!isDonation && (
              <>
                <Text style={[typography.tiny, { color: colors.textSecondary }]}>
                  per {unitSingular(listing.unit)}
                </Text>
                {listing.originalPrice ? (
                  <Text
                    style={[
                      typography.tiny,
                      { color: colors.textSecondary, textDecorationLine: 'line-through' },
                    ]}
                  >
                    ₹{listing.originalPrice}
                  </Text>
                ) : null}
              </>
            )}
          </View>
        </View>
      </View>

      {/* Footer facts */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          backgroundColor: colors.cardMuted,
        }}
      >
        <Fact
          icon="location-outline"
          label={
            showOwnerActions
              ? listing.area
              : `${formatDistance(listing.distanceKm)} · ${listing.area}`
          }
        />
        <Fact
          icon="time-outline"
          label={collectionWindow(listing.availableUntil)}
          tone={closed ? colors.danger : undefined}
        />
        <Fact icon={fulfilment.icon} label={fulfilment.shortLabel} hideBelow />
      </View>

      {showOwnerActions && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }}
        >
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {quantityLabel(listing.remainingQuantity, listing.unit)} left
          </Text>
          {onRemove && (
            <Pressable
              onPress={onRemove}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Take down ${listing.title}`}
            >
              <Text style={[typography.caption, { color: colors.danger, fontWeight: '600' }]}>
                Take it down
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </Pressable>
  );
}

function Fact({
  icon,
  label,
  tone,
  hideBelow = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  tone?: string;
  /** Drops off first when the row is tight. */
  hideBelow?: boolean;
}) {
  const { colors, typography } = useTheme();
  const color = tone ?? colors.textSecondary;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        flexShrink: hideBelow ? 1 : 0,
      }}
    >
      <Ionicons name={icon} size={12} color={color} />
      <Text style={[typography.tiny, { color, fontWeight: '600' }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}
