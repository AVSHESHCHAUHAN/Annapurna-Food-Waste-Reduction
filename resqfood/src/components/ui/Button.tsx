import React from 'react';
import {
  Pressable,
  Text,
  ActivityIndicator,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { MIN_TOUCH } from '../../constants/theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  icon?: keyof typeof Ionicons.glyphMap;
  iconPosition?: 'left' | 'right';
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconPosition = 'left',
  loading = false,
  disabled = false,
  fullWidth = false,
  style,
}: Props) {
  const { colors, radius } = useTheme();
  const isDisabled = disabled || loading;

  const heights: Record<Size, number> = { sm: MIN_TOUCH, md: 50, lg: 56 };
  const paddings: Record<Size, number> = { sm: 14, md: 20, lg: 24 };
  const fontSizes: Record<Size, number> = { sm: 14, md: 15, lg: 16 };

  const bg: Record<Variant, string> = {
    primary: colors.primary,
    secondary: colors.card,
    ghost: 'transparent',
    // The badge pair, not the status red: label text on `colors.danger` is
    // only about 3.3:1, and a button label has to clear 4.5:1.
    danger: colors.badge,
  };
  const fg: Record<Variant, string> = {
    primary: colors.textOnPrimary,
    secondary: colors.text,
    ghost: colors.primary,
    danger: colors.textOnBadge,
  };

  return (
    <Pressable
      onPress={isDisabled ? undefined : onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        {
          height: heights[size],
          paddingHorizontal: paddings[size],
          borderRadius: radius.md,
          backgroundColor: bg[variant],
          borderWidth: variant === 'secondary' ? 1 : 0,
          borderColor: colors.border,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
          opacity: isDisabled ? 0.5 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg[variant]} />
      ) : (
        <>
          {icon && iconPosition === 'left' && (
            <Ionicons name={icon} size={fontSizes[size] + 3} color={fg[variant]} />
          )}
          <Text style={{ fontSize: fontSizes[size], fontWeight: '600', color: fg[variant] }}>
            {label}
          </Text>
          {icon && iconPosition === 'right' && (
            <Ionicons name={icon} size={fontSizes[size] + 3} color={fg[variant]} />
          )}
        </>
      )}
    </Pressable>
  );
}
