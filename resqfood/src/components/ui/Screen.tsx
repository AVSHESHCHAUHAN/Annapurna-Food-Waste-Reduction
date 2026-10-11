import React from 'react';
import {
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleProp,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';

type Props = {
  children: React.ReactNode;
  /** Wraps content in a ScrollView — off for screens that manage their own list. */
  scroll?: boolean;
  /** Lifts content above the keyboard. On for any screen with inputs. */
  avoidKeyboard?: boolean;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
};

/**
 * Standard screen frame: background colour, safe-area insets and keyboard
 * handling in one place, so no screen has to reimplement them.
 */
export function Screen({
  children,
  scroll = false,
  avoidKeyboard = false,
  padded = true,
  style,
  contentStyle,
}: Props) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();

  const padding = padded ? { paddingHorizontal: spacing['2xl'] } : null;

  const inner = scroll ? (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        { flexGrow: 1, paddingBottom: insets.bottom + spacing['2xl'] },
        padding,
        contentStyle,
      ]}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1, paddingBottom: insets.bottom }, padding, contentStyle]}>{children}</View>
  );

  const body = avoidKeyboard ? (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {inner}
    </KeyboardAvoidingView>
  ) : (
    inner
  );

  return (
    <View style={[{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }, style]}>
      {body}
    </View>
  );
}
