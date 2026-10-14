import React, { useEffect, useRef } from 'react';
import { View, Text, Animated, Easing, AccessibilityInfo } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';

export function ChatBubble({
  role,
  text,
  children,
}: {
  role: 'user' | 'assistant';
  text: string;
  /** Recipe or item cards attached beneath an assistant message. */
  children?: React.ReactNode;
}) {
  const { colors, spacing, typography, radius } = useTheme();
  const isUser = role === 'user';

  return (
    <View style={{ alignItems: isUser ? 'flex-end' : 'flex-start', gap: spacing.sm }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-end',
          gap: spacing.sm,
          maxWidth: '92%',
        }}
      >
        {!isUser && (
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 14,
              backgroundColor: colors.primary,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 2,
            }}
          >
            <Ionicons name="sparkles" size={14} color={colors.textOnPrimary} />
          </View>
        )}

        <View
          style={{
            backgroundColor: isUser ? colors.primary : colors.card,
            borderWidth: isUser ? 0 : 1,
            borderColor: colors.border,
            borderRadius: radius.lg,
            borderBottomRightRadius: isUser ? 6 : radius.lg,
            borderBottomLeftRadius: isUser ? radius.lg : 6,
            paddingVertical: spacing.md,
            paddingHorizontal: spacing.lg,
            flexShrink: 1,
          }}
        >
          <Text
            style={[
              typography.body,
              { color: isUser ? colors.textOnPrimary : colors.text, lineHeight: 22 },
            ]}
          >
            {text}
          </Text>
        </View>
      </View>

      {children && <View style={{ alignSelf: 'stretch', paddingLeft: 36 }}>{children}</View>}
    </View>
  );
}

/** Three dots that fade in sequence while a reply is being prepared. */
export function TypingIndicator() {
  const { colors, spacing, radius } = useTheme();
  const dots = [useRef(new Animated.Value(0.3)).current, useRef(new Animated.Value(0.3)).current, useRef(new Animated.Value(0.3)).current];

  useEffect(() => {
    let loops: Animated.CompositeAnimation[] = [];
    let cancelled = false;

    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled || reduce) return;
        loops = dots.map((dot, i) =>
          Animated.loop(
            Animated.sequence([
              Animated.delay(i * 160),
              Animated.timing(dot, { toValue: 1, duration: 340, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
              Animated.timing(dot, { toValue: 0.3, duration: 340, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
              Animated.delay((2 - i) * 160),
            ])
          )
        );
        loops.forEach((l) => l.start());
      });

    return () => {
      cancelled = true;
      loops.forEach((l) => l.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View
      accessibilityLabel="Annapurna AI is thinking"
      style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}
    >
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: 14,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="sparkles" size={14} color={colors.textOnPrimary} />
      </View>
      <View
        style={{
          flexDirection: 'row',
          gap: 5,
          alignItems: 'center',
          backgroundColor: colors.card,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: radius.lg,
          borderBottomLeftRadius: 6,
          paddingVertical: 14,
          paddingHorizontal: spacing.lg,
        }}
      >
        {dots.map((dot, i) => (
          <Animated.View
            key={i}
            style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: colors.textSecondary,
              opacity: dot,
            }}
          />
        ))}
      </View>
    </View>
  );
}
