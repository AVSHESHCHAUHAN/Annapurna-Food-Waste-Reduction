import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';

/**
 * The Annapurna mark: a leaf inside a rounded badge, wrapped by a broken
 * ring. The gap in the ring is food that was about to be wasted — a cycle
 * that was about to break, closed again.
 */
export function LogoMark({ size = 88 }: { size?: number }) {
  const { colors } = useTheme();
  const ringSize = size;
  const badgeSize = size * 0.66;

  return (
    <View style={{ width: ringSize, height: ringSize, alignItems: 'center', justifyContent: 'center' }}>
      {/* Broken ring — two arcs with a deliberate gap at top-right */}
      <View
        style={{
          position: 'absolute',
          width: ringSize,
          height: ringSize,
          borderRadius: ringSize / 2,
          borderWidth: Math.max(3, size * 0.045),
          borderColor: colors.primary,
          borderTopColor: 'transparent',
          borderRightColor: 'transparent',
          transform: [{ rotate: '-45deg' }],
        }}
      />
      <View
        style={{
          position: 'absolute',
          width: ringSize,
          height: ringSize,
          borderRadius: ringSize / 2,
          borderWidth: Math.max(3, size * 0.045),
          borderColor: 'transparent',
          borderTopColor: colors.primaryDark,
          transform: [{ rotate: '45deg' }],
        }}
      />
      {/* Leaf badge */}
      <View
        style={{
          width: badgeSize,
          height: badgeSize,
          borderRadius: badgeSize * 0.34,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="leaf" size={badgeSize * 0.52} color={colors.textOnPrimary} />
      </View>
    </View>
  );
}

/** Wordmark: "Anna" (food) in brand green, "purna" (complete) in ink. */
export function Wordmark({ size = 34 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Text style={{ fontSize: size, fontWeight: '800', color: colors.primary, letterSpacing: -0.5 }}>Anna</Text>
      <Text style={{ fontSize: size, fontWeight: '800', color: colors.text, letterSpacing: -0.5 }}>purna</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
