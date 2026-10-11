import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { CLAIM_STATUSES, CLAIM_TRACK, FULFILMENT } from '../../constants/marketplace';
import { collectionWindow, windowClosed } from '../../utils/dates';
import { quantityLabel } from '../../utils/units';
import type { Claim, ClaimStatus } from '../../types';

type Action = { label: string; status: ClaimStatus; tone: 'primary' | 'neutral' | 'danger' };

/**
 * One request, with its progress and whatever the viewer can do about it.
 *
 * The same card serves both sides — the household or NGO that asked, and the
 * business that was asked. `side` decides the wording and which actions are
 * offered; the shape of the record is identical either way.
 */
export function ClaimCard({
  claim,
  side,
  busy,
  onAct,
  onOpenListing,
}: {
  claim: Claim;
  side: 'mine' | 'incoming';
  busy: boolean;
  onAct: (status: ClaimStatus) => void;
  onOpenListing: () => void;
}) {
  const { colors, spacing, typography, radius } = useTheme();

  const status = CLAIM_STATUSES[claim.status];
  const fulfilment = FULFILMENT[claim.fulfilment];
  const isDonation = claim.listingKind === 'donation';
  const closed = windowClosed(claim.availableUntil);
  const finished = claim.status === 'collected';
  const ended = status.step === -1;

  const tone =
    status.tone === 'good' ? colors.success : status.tone === 'bad' ? colors.danger : colors.warning;

  const actions: Action[] =
    side === 'incoming'
      ? claim.status === 'pending'
        ? [
            { label: 'Confirm', status: 'accepted', tone: 'primary' },
            { label: 'Decline', status: 'rejected', tone: 'danger' },
          ]
        : claim.status === 'accepted'
          ? [{ label: 'Mark collected', status: 'collected', tone: 'primary' }]
          : []
      : claim.status === 'pending'
        ? [{ label: 'Cancel request', status: 'cancelled', tone: 'danger' }]
        : claim.status === 'accepted'
          ? [
              { label: 'I collected it', status: 'collected', tone: 'primary' },
              { label: 'Cancel', status: 'cancelled', tone: 'neutral' },
            ]
          : [];

  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: 'hidden',
        opacity: busy ? 0.55 : 1,
      }}
    >
      <Pressable
        onPress={onOpenListing}
        accessibilityRole="button"
        accessibilityLabel={`${claim.listingTitle}, ${status.label}`}
        style={({ pressed }) => ({ padding: spacing.lg, gap: spacing.md, opacity: pressed ? 0.85 : 1 })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={1}>
              {claim.listingTitle}
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]} numberOfLines={1}>
              {side === 'mine' ? claim.ownerName : claim.claimantName} · {claim.area}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 3 }}>
            <Text style={[typography.bodyStrong, { color: isDonation ? colors.primary : colors.text }]}>
              {claim.total === 0 ? 'Free' : `₹${claim.total}`}
            </Text>
            <Text style={[typography.tiny, { color: colors.textSecondary }]}>
              {quantityLabel(claim.quantity, claim.unit)}
            </Text>
          </View>
        </View>

        {/* Progress — three steps, or a single line when it ended early */}
        {ended ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name={status.icon} size={15} color={tone} />
            <Text style={[typography.caption, { color: tone, fontWeight: '600' }]}>
              {status.label} — {status.description}
            </Text>
          </View>
        ) : (
          <View style={{ gap: 7 }}>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {CLAIM_TRACK.map((step, i) => (
                <View
                  key={step}
                  style={{
                    flex: 1,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: i <= status.step ? colors.primary : colors.border,
                  }}
                />
              ))}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name={status.icon} size={15} color={finished ? colors.success : tone} />
              <Text
                style={[
                  typography.caption,
                  { color: finished ? colors.success : colors.text, fontWeight: '600', flex: 1 },
                ]}
              >
                {status.label}
              </Text>
              {!finished && (
                <Text
                  style={[
                    typography.tiny,
                    { color: closed ? colors.danger : colors.textSecondary, fontWeight: '600' },
                  ]}
                >
                  {collectionWindow(claim.availableUntil)}
                </Text>
              )}
            </View>
            <Text style={[typography.tiny, { color: colors.textSecondary, lineHeight: 16 }]}>
              {status.description} {!finished && !closed ? fulfilment.label + '.' : ''}
            </Text>
          </View>
        )}
      </Pressable>

      {actions.length > 0 && (
        <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border }}>
          {actions.map((action, i) => (
            <Pressable
              key={action.status}
              onPress={() => onAct(action.status)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`${action.label}: ${claim.listingTitle}`}
              style={({ pressed }) => ({
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: spacing.md,
                borderLeftWidth: i === 0 ? 0 : 1,
                borderLeftColor: colors.border,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    fontWeight: '700',
                    color:
                      action.tone === 'danger'
                        ? colors.danger
                        : action.tone === 'primary'
                          ? colors.primary
                          : colors.textSecondary,
                  },
                ]}
              >
                {action.label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
