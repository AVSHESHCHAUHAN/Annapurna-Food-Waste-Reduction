import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';

const CANVAS = 240;

function Canvas({ children }: { children: React.ReactNode }) {
  const { colors, radius } = useTheme();
  return (
    <View
      // Purely decorative. Each of these is dozens of nested views with
      // scraps of label text inside; read aloud they are noise between the
      // slide's real heading and its body. The slide copy says everything
      // the picture does.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: CANVAS,
        height: CANVAS,
        borderRadius: radius['2xl'],
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {children}
    </View>
  );
}

/** Screen 1 — groceries lined up on a shelf, each one accounted for. */
export function InventoryIllustration() {
  const { colors, radius } = useTheme();
  const items: { icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
    { icon: 'water', label: 'Milk' },
    { icon: 'nutrition', label: 'Veggies' },
    { icon: 'pizza', label: 'Bread' },
  ];

  return (
    <Canvas>
      <View
        style={{
          width: 172,
          backgroundColor: colors.card,
          borderRadius: radius.lg,
          padding: 12,
          gap: 8,
        }}
      >
        {items.map((it, i) => (
          <View
            key={it.label}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              backgroundColor: i === 0 ? colors.primarySoft : colors.cardMuted,
              borderRadius: radius.sm,
              paddingVertical: 9,
              paddingHorizontal: 10,
            }}
          >
            <Ionicons name={it.icon} size={16} color={colors.primaryDark} />
            <Text style={{ fontSize: 12.5, fontWeight: '600', color: colors.text, flex: 1 }}>
              {it.label}
            </Text>
            <View
              style={{
                width: 16,
                height: 16,
                borderRadius: 8,
                backgroundColor: colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="checkmark" size={11} color={colors.textOnPrimary} />
            </View>
          </View>
        ))}
      </View>
    </Canvas>
  );
}

/** Screen 2 — one item, counting down, caught before it turns. */
export function ExpiryIllustration() {
  const { colors, radius } = useTheme();
  return (
    <Canvas>
      <View style={{ alignItems: 'center' }}>
        {/* Countdown ring: three-quarters elapsed, one quarter left */}
        <View style={{ width: 118, height: 118, alignItems: 'center', justifyContent: 'center' }}>
          <View
            style={{
              position: 'absolute',
              width: 118,
              height: 118,
              borderRadius: 59,
              borderWidth: 9,
              borderColor: colors.card,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: 118,
              height: 118,
              borderRadius: 59,
              borderWidth: 9,
              borderColor: 'transparent',
              borderTopColor: colors.warning,
              borderRightColor: colors.warning,
              transform: [{ rotate: '-30deg' }],
            }}
          />
          <View
            style={{
              width: 74,
              height: 74,
              borderRadius: 37,
              backgroundColor: colors.card,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="water" size={30} color={colors.primaryDark} />
          </View>
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            marginTop: 14,
            backgroundColor: colors.warningSoft,
            borderRadius: radius.pill,
            paddingVertical: 6,
            paddingHorizontal: 12,
          }}
        >
          <Ionicons name="alarm" size={13} color={colors.warning} />
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.warning }}>
            Expires tomorrow
          </Text>
        </View>
      </View>
    </Canvas>
  );
}

/** Screen 3 — surplus moving from one kitchen to a neighbour's plate. */
export function ShareIllustration() {
  const { colors, radius } = useTheme();

  const Node = ({ icon, label }: { icon: keyof typeof Ionicons.glyphMap; label: string }) => (
    <View style={{ alignItems: 'center', gap: 7 }}>
      <View
        style={{
          width: 60,
          height: 60,
          borderRadius: radius.lg,
          backgroundColor: colors.card,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={26} color={colors.primaryDark} />
      </View>
      <Text style={{ fontSize: 11.5, fontWeight: '600', color: colors.primaryDark }}>{label}</Text>
    </View>
  );

  return (
    <Canvas>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Node icon="storefront" label="Surplus" />

        {/* Transit path */}
        <View style={{ alignItems: 'center', gap: 5, marginBottom: 18 }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="heart" size={17} color={colors.textOnPrimary} />
          </View>
          <View style={{ flexDirection: 'row', gap: 3 }}>
            {[0, 1, 2].map((i) => (
              <View
                key={i}
                style={{
                  width: 5,
                  height: 5,
                  borderRadius: 2.5,
                  backgroundColor: colors.primary,
                  opacity: 0.35 + i * 0.3,
                }}
              />
            ))}
          </View>
        </View>

        <Node icon="people" label="Community" />
      </View>
    </Canvas>
  );
}
