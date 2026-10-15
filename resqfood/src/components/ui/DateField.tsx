import React, { useState } from 'react';
import { View, Text, TextInput, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { Chip } from './Chip';
import { daysFromNow, daysUntil } from '../../utils/dates';

/** dd/mm/yyyy — the format used across India, and unambiguous when typed. */
function toDisplay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function fromDisplay(text: string): string | null {
  const m = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  // Round-trip check rejects impossible dates like 31/02/2026.
  if (d.getDate() !== Number(dd) || d.getMonth() !== Number(mm) - 1) return null;
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

type Preset = { label: string; days: number };

/**
 * Date entry without a native picker dependency.
 *
 * Presets cover the common cases in one tap; the text field handles
 * anything else. Both work identically on web and native, which a platform
 * date picker would not.
 */
export function DateField({
  label,
  value,
  onChange,
  presets,
  error,
  minToday = false,
  suggested = false,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  presets?: Preset[];
  error?: string | null;
  /** Shows a warning when a date in the past is chosen. */
  minToday?: boolean;
  /** The value is only a guess: no preset is shown as chosen until the user picks. */
  suggested?: boolean;
}) {
  const { colors, spacing, typography, radius } = useTheme();
  const [text, setText] = useState(toDisplay(value));
  const [focused, setFocused] = useState(false);

  // Keep the text field in sync when a preset changes the value externally.
  React.useEffect(() => {
    if (!focused) setText(toDisplay(value));
  }, [value, focused]);

  function commit(next: string) {
    setText(next);
    const iso = fromDisplay(next);
    if (iso) onChange(iso);
  }

  const parsed = fromDisplay(text);
  const invalid = text.length > 0 && !parsed;
  const inPast = minToday && parsed !== null && daysUntil(parsed) < 0;
  const borderColor = error || invalid ? colors.danger : focused ? colors.primary : colors.border;

  const selectedPreset = suggested
    ? undefined
    : presets?.find((p) => toDisplay(daysFromNow(p.days)) === toDisplay(value));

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
        <Ionicons name="calendar-outline" size={18} color={focused ? colors.primary : colors.textSecondary} />
        <TextInput
          value={text}
          onChangeText={commit}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setText(toDisplay(value));
          }}
          placeholder="dd/mm/yyyy"
          placeholderTextColor={colors.textSecondary}
          keyboardType="numbers-and-punctuation"
          accessibilityLabel={label}
          maxLength={10}
          style={{ flex: 1, fontSize: 15, color: colors.text, outlineStyle: 'none' } as any}
        />
      </View>

      {presets && presets.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ height: 36, marginTop: 2 }}
          contentContainerStyle={{ gap: spacing.sm }}
        >
          {presets.map((p) => (
            <Chip
              key={p.label}
              label={p.label}
              selected={selectedPreset?.label === p.label}
              onPress={() => onChange(daysFromNow(p.days))}
            />
          ))}
        </ScrollView>
      )}

      {error || invalid ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Ionicons name="alert-circle" size={13} color={colors.danger} />
          <Text style={[typography.caption, { color: colors.danger, flex: 1 }]}>
            {error ?? 'Enter a date as dd/mm/yyyy'}
          </Text>
        </View>
      ) : inPast ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Ionicons name="information-circle" size={13} color={colors.warning} />
          <Text style={[typography.caption, { color: colors.warning, flex: 1 }]}>
            That date has already passed — the item will show as past its date.
          </Text>
        </View>
      ) : null}
    </View>
  );
}
