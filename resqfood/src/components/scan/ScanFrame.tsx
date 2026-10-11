import React, { useEffect, useRef } from 'react';
import { View, Text, Animated, Easing, AccessibilityInfo } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';

const SIZE = 250;
const CORNER = 34;
const THICKNESS = 4;

/**
 * Viewfinder overlay: four corner brackets and a sweeping line.
 *
 * The brackets mark where to hold the barcode; the sweep is the only
 * moving thing on screen, so it reads as "looking" rather than decoration.
 */
export function ScanFrame({ hint }: { hint: string }) {
  const { colors, spacing, typography, radius } = useTheme();
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;

    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled || reduce) return;
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(sweep, { toValue: 1, duration: 1700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
            Animated.timing(sweep, { toValue: 0, duration: 1700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          ])
        );
        loop.start();
      });

    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [sweep]);

  const translateY = sweep.interpolate({ inputRange: [0, 1], outputRange: [6, SIZE - 10] });

  const corner = (pos: 'tl' | 'tr' | 'bl' | 'br') => {
    const isTop = pos === 'tl' || pos === 'tr';
    const isLeft = pos === 'tl' || pos === 'bl';
    return (
      <View
        key={pos}
        style={{
          position: 'absolute',
          [isTop ? 'top' : 'bottom']: 0,
          [isLeft ? 'left' : 'right']: 0,
          width: CORNER,
          height: CORNER,
          borderColor: colors.primary,
          borderTopWidth: isTop ? THICKNESS : 0,
          borderBottomWidth: isTop ? 0 : THICKNESS,
          borderLeftWidth: isLeft ? THICKNESS : 0,
          borderRightWidth: isLeft ? 0 : THICKNESS,
          borderTopLeftRadius: pos === 'tl' ? radius.md : 0,
          borderTopRightRadius: pos === 'tr' ? radius.md : 0,
          borderBottomLeftRadius: pos === 'bl' ? radius.md : 0,
          borderBottomRightRadius: pos === 'br' ? radius.md : 0,
        } as never}
      />
    );
  };

  return (
    <View style={{ alignItems: 'center', gap: spacing.xl }}>
      <View style={{ width: SIZE, height: SIZE }}>
        {(['tl', 'tr', 'bl', 'br'] as const).map(corner)}
        <Animated.View
          style={{
            position: 'absolute',
            left: 10,
            right: 10,
            height: 2,
            borderRadius: 2,
            backgroundColor: colors.primary,
            transform: [{ translateY }],
          }}
        />
      </View>

      <Text
        style={[
          typography.body,
          {
            color: colors.textOnCamera,
            textAlign: 'center',
            maxWidth: 280,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.sm,
            backgroundColor: colors.overlay,
            borderRadius: radius.pill,
            overflow: 'hidden',
          },
        ]}
      >
        {hint}
      </Text>
    </View>
  );
}
