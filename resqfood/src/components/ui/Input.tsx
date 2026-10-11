import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';

type Props = TextInputProps & {
  label: string;
  error?: string | null;
  hint?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Renders a show/hide toggle and masks the value. */
  secure?: boolean;
  /**
   * Marks the field red without printing a message underneath — for when the
   * explanation is already shown elsewhere, such as a form-level error banner.
   */
  invalid?: boolean;
};

export function Input({ label, error, hint, icon, secure = false, invalid = false, style, ...rest }: Props) {
  const { colors, radius, typography, spacing } = useTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const borderColor = error || invalid ? colors.danger : focused ? colors.primary : colors.border;

  return (
    <View style={{ gap: 6 }}>
      <Text style={[typography.caption, { color: colors.textSecondary }]}>{label}</Text>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          height: 52,
          paddingHorizontal: spacing.lg,
          borderRadius: radius.md,
          borderWidth: 1.5,
          borderColor,
          backgroundColor: colors.card,
        }}
      >
        {icon && <Ionicons name={icon} size={18} color={focused ? colors.primary : colors.textSecondary} />}

        <TextInput
          {...rest}
          secureTextEntry={secure && !revealed}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel={label}
          style={[
            {
              flex: 1,
              fontSize: 15,
              color: colors.text,
              // Removes the default focus outline that react-native-web adds
              // on top of our own focus border.
              outlineStyle: 'none',
            } as any,
            style,
          ]}
        />

        {secure && (
          <Pressable
            onPress={() => setRevealed((v) => !v)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
          >
            <Ionicons name={revealed ? 'eye-off' : 'eye'} size={18} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>

      {/* Error takes priority over hint — never show both. */}
      {error ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Ionicons name="alert-circle" size={13} color={colors.danger} />
          <Text style={[typography.caption, { color: colors.danger, flex: 1 }]}>{error}</Text>
        </View>
      ) : hint ? (
        <Text style={[typography.caption, { color: colors.textSecondary }]}>{hint}</Text>
      ) : null}
    </View>
  );
}
