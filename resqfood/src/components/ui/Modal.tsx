import React from 'react';
import { View, Pressable, Modal as RNModal, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';

/**
 * Bottom sheet. Uses the platform Modal so it sits above the camera view
 * and the tab bar, which an absolutely-positioned View cannot do reliably.
 */
export function Modal({
  open,
  onClose,
  children,
  maxWidth = 480,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: number;
}) {
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <RNModal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: colors.overlay }}>
        {/* Tapping the dimmed area closes the sheet. */}
        <Pressable
          style={{ flex: 1 }}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />

        <View
          style={{
            backgroundColor: colors.card,
            borderTopLeftRadius: radius['2xl'],
            borderTopRightRadius: radius['2xl'],
            paddingTop: spacing.md,
            paddingBottom: Math.max(insets.bottom, spacing.xl),
            maxHeight: '88%',
            width: '100%',
            maxWidth,
            alignSelf: 'center',
          }}
        >
          {/* Grab handle */}
          <View
            style={{
              width: 38,
              height: 4,
              borderRadius: 2,
              backgroundColor: colors.border,
              alignSelf: 'center',
              marginBottom: spacing.lg,
            }}
          />
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: spacing['2xl'] }}
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </RNModal>
  );
}
