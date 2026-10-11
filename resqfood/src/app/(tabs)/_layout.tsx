import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { Tabs, Redirect } from 'expo-router';
import { useTheme } from '../../theme/ThemeProvider';
import { TabBar } from '../../components/navigation/TabBar';
import { useAuthStore } from '../../store/authStore';
import { ALL_TABS, ROLE_NAV, visibleTabs } from '../../constants/navigation';

export default function TabsLayout() {
  const { colors } = useTheme();
  const { user, initialising } = useAuthStore();

  // Wait for the stored session to be checked before deciding — otherwise a
  // signed-in user is bounced to the login screen for a frame on every launch.
  if (initialising) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  // The gate for every signed-in screen in the app.
  if (!user) return <Redirect href="/auth/login" />;

  const nav = ROLE_NAV[user.accountType];
  const visible = visibleTabs(user.accountType);
  const labelFor = (key: string) => nav.tabs.find((t) => t.key === key)?.label ?? '';

  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
      tabBar={(props) => <TabBar {...props} />}
    >
      {/* Every tab file is declared; the ones this role has no use for are
          given `href: null`, which keeps them out of the bar and out of the
          navigation state rather than rendering an empty screen. */}
      {ALL_TABS.map((key) => (
        <Tabs.Screen
          key={key}
          name={key}
          options={{ title: labelFor(key), href: visible.has(key) ? undefined : null }}
        />
      ))}
    </Tabs>
  );
}
