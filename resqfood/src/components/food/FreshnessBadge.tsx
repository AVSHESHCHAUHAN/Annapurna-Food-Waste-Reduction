import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import type { FreshnessStatus } from '../../types';

type IconName = keyof typeof Ionicons.glyphMap;

const CONFIG: Record<FreshnessStatus, { label: string; icon: IconName }> = {
  fresh: { label: 'Fresh', icon: 'checkmark-circle' },
  expiring: { label: 'Use soon', icon: 'alarm' },
  expired: { label: 'Past date', icon: 'close-circle' },
};

/**
 * Status pill.
 *
 * Carries an icon and a word as well as a colour, because colour alone is
 * not a usable signal for everyone — that is an explicit requirement here,
 * not a nicety.
 */
export function FreshnessBadge({ status, compact = false }: { status: FreshnessStatus; compact?: boolean }) {
  const { colors, radius, typography } = useTheme();
  const { label, icon } = CONFIG[status];

  const fg =
    status === 'fresh' ? colors.success : status === 'expiring' ? colors.warning : colors.danger;
  const bg =
    status === 'fresh' ? colors.successSoft : status === 'expiring' ? colors.warningSoft : colors.dangerSoft;

  return (
    <View
      accessibilityLabel={`Status: ${label}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: bg,
        borderRadius: radius.pill,
        paddingVertical: compact ? 3 : 5,
        paddingHorizontal: compact ? 8 : 10,
        alignSelf: 'flex-start',
      }}
    >
      <Ionicons name={icon} size={compact ? 11 : 13} color={fg} />
      <Text style={[compact ? typography.tiny : typography.caption, { color: fg, fontWeight: '600' }]}>
        {label}
      </Text>
    </View>
  );
}
