import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';

type Tone = 'error' | 'success' | 'info' | 'warning';

const ICONS: Record<Tone, keyof typeof Ionicons.glyphMap> = {
  error: 'alert-circle',
  success: 'checkmark-circle',
  info: 'information-circle',
  warning: 'warning',
};

/** Inline message block — used for form-level errors and confirmations. */
export function Banner({
  tone = 'info',
  message,
  onDismiss,
}: {
  tone?: Tone;
  message: string;
  onDismiss?: () => void;
}) {
  const { colors, radius, typography, spacing } = useTheme();

  const bg: Record<Tone, string> = {
    error: colors.dangerSoft,
    success: colors.successSoft,
    info: colors.primarySoft,
    warning: colors.warningSoft,
  };
  const fg: Record<Tone, string> = {
    error: colors.danger,
    success: colors.success,
    info: colors.primaryDark,
    warning: colors.warning,
  };

  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        backgroundColor: bg[tone],
        borderRadius: radius.md,
        padding: spacing.md,
      }}
    >
      <Ionicons name={ICONS[tone]} size={18} color={fg[tone]} style={{ marginTop: 1 }} />
      <Text style={[typography.caption, { color: fg[tone], flex: 1, lineHeight: 19 }]}>{message}</Text>
      {onDismiss && (
        <Pressable onPress={onDismiss} hitSlop={10} accessibilityRole="button" accessibilityLabel="Dismiss">
          <Ionicons name="close" size={16} color={fg[tone]} />
        </Pressable>
      )}
    </View>
  );
}
