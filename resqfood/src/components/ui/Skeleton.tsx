import React, { useEffect, useRef } from 'react';
import { Animated, View, Easing, AccessibilityInfo, StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

/**
 * Shimmering placeholder block. Used while data loads so screens never
 * show a blank white area.
 */
export function Skeleton({
  width,
  height,
  radius: r,
  style,
}: {
  width?: number | `${number}%`;
  height: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, radius } = useTheme();
  const pulse = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;

    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled || reduce) return;
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(pulse, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
            Animated.timing(pulse, { toValue: 0.4, duration: 750, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          ])
        );
        loop.start();
      });

    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [pulse]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width: width ?? '100%',
          height,
          borderRadius: r ?? radius.sm,
          backgroundColor: colors.cardMuted,
          opacity: pulse,
        },
        style,
      ]}
    />
  );
}

/** The loading shape of a food card, so the list does not jump on load. */
export function FoodCardSkeleton() {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        backgroundColor: colors.card,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.md,
      }}
    >
      <Skeleton width={48} height={48} radius={radius.md} />
      <View style={{ flex: 1, gap: 8 }}>
        <Skeleton width="55%" height={13} />
        <Skeleton width="35%" height={11} />
      </View>
      <Skeleton width={58} height={22} radius={radius.pill} />
    </View>
  );
}
