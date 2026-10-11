import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';

/** Selectable filter pill, optionally showing a count. */
export function Chip({
  label,
  selected = false,
  count,
  icon,
  onPress,
  accent,
}: {
  label: string;
  selected?: boolean;
  count?: number;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  /** Overrides the selected colour, e.g. amber for "Expiring soon". */
  accent?: string;
}) {
  const { colors, radius, typography } = useTheme();
  const active = accent ?? colors.primary;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={count === undefined ? label : `${label}, ${count}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 36,
        paddingHorizontal: 14,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: selected ? active : colors.border,
        backgroundColor: selected ? active : colors.card,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {icon && (
        <Ionicons name={icon} size={14} color={selected ? colors.textOnPrimary : colors.textSecondary} />
      )}
      <Text
        style={[
          typography.caption,
          { color: selected ? colors.textOnPrimary : colors.text, fontWeight: '600' },
        ]}
      >
        {label}
      </Text>
      {count !== undefined && (
        <View
          style={{
            minWidth: 18,
            paddingHorizontal: 5,
            height: 18,
            borderRadius: 9,
            alignItems: 'center',
            justifyContent: 'center',
            // The wash has to match the ink sitting on it: dark mode's
            // textOnPrimary is near-black, so a white wash would put
            // near-black text on white.
            backgroundColor: selected ? colors.onPrimaryWash : colors.cardMuted,
          }}
        >
          <Text
            style={[
              typography.tiny,
              { color: selected ? colors.textOnPrimary : colors.textSecondary },
            ]}
          >
            {count}
          </Text>
        </View>
      )}
    </Pressable>
  );
}
