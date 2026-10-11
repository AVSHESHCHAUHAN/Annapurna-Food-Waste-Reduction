import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ThemeProvider, useTheme } from '../theme/ThemeProvider';
import { useAuthStore } from '../store/authStore';
import { useSettingsStore } from '../store/settingsStore';

function RootNavigator() {
  const { colors, isDark } = useTheme();
  const restore = useAuthStore((s) => s.restore);
  const loadSettings = useSettingsStore((s) => s.load);

  // Read any saved session once, at app start, before the first route
  // decision is made.
  useEffect(() => {
    restore();
    // Preferences change how the very first screen reads — what counts as
    // "needs using" — so they are loaded before anything is drawn from them.
    loadSettings();
  }, [restore, loadSettings]);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'fade',
        }}
      />
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <RootNavigator />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
