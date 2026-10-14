import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from '../ui/Button';

/**
 * Camera permission is asked for at the moment it is needed, with the
 * reason stated first — never as a burst of prompts on launch.
 */
export function PermissionGate({
  state,
  onRequest,
  onCancel,
  reason,
}: {
  state: 'undetermined' | 'denied' | 'unavailable';
  onRequest: () => void;
  onCancel: () => void;
  reason: string;
}) {
  const { colors, spacing, typography, radius } = useTheme();

  const copy = {
    undetermined: {
      icon: 'camera-outline' as const,
      title: 'Camera access needed',
      body: reason,
      action: 'Allow camera',
    },
    denied: {
      icon: 'camera-reverse-outline' as const,
      title: 'Camera is blocked',
      body: 'Annapurna does not have permission to use the camera. Turn it on in your device settings, or add the item by typing it in.',
      action: 'Try again',
    },
    unavailable: {
      icon: 'desktop-outline' as const,
      title: 'No camera here',
      body: 'This device or browser does not give Annapurna a camera to use. You can still add food by typing it in.',
      action: '',
    },
  }[state];

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: spacing['2xl'],
        gap: spacing.lg,
      }}
    >
      <View
        style={{
          width: 76,
          height: 76,
          borderRadius: radius['2xl'],
          backgroundColor: colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={copy.icon} size={33} color={colors.primary} />
      </View>

      <View style={{ alignItems: 'center', gap: spacing.xs }}>
        <Text style={[typography.h3, { color: colors.text, textAlign: 'center' }]}>{copy.title}</Text>
        <Text
          style={[
            typography.body,
            { color: colors.textSecondary, textAlign: 'center', maxWidth: 300, lineHeight: 21 },
          ]}
        >
          {copy.body}
        </Text>
      </View>

      <View style={{ alignSelf: 'stretch', gap: spacing.md, marginTop: spacing.sm }}>
        {copy.action ? <Button label={copy.action} onPress={onRequest} size="lg" fullWidth /> : null}
        <Button label="Enter manually instead" onPress={onCancel} variant="secondary" size="lg" fullWidth />
      </View>
    </View>
  );
}
