import React from 'react';
import { Pressable, Text, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';

export function SocialButton({
  provider,
  label,
  onPress,
  loading = false,
  disabled = false,
}: {
  provider: 'google' | 'apple';
  label: string;
  onPress?: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  const { colors, radius } = useTheme();
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={isDisabled ? undefined : onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => ({
        height: 52,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        opacity: isDisabled ? 0.55 : pressed ? 0.85 : 1,
      })}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.text} />
      ) : (
        <>
          <Ionicons
            name={provider === 'google' ? 'logo-google' : 'logo-apple'}
            size={19}
            color={colors.text}
          />
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}
