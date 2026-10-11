import React from 'react';
import { View, Text, Pressable, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
// Expo Router bundles its own copy of the bottom-tabs types. Importing from
// the standalone @react-navigation/bottom-tabs package instead gives a
// near-identical but incompatible type, so take it from here.
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { useTheme } from '../../theme/ThemeProvider';
import { useAuthStore } from '../../store/authStore';
import { ROLE_NAV, type TabKey } from '../../constants/navigation';

/**
 * The bottom bar, built from the role's own navigation.
 *
 * Written by hand rather than configured through options because the raised
 * centre action sits above the bar, which a default tab button cannot do —
 * and because not every role has one. An NGO creates nothing, so it gets a
 * plain four-tab bar instead of a button with nothing behind it.
 */
export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors, typography, shadow } = useTheme();
  const insets = useSafeAreaInsets();
  const accountType = useAuthStore((s) => s.user?.accountType) ?? 'consumer';

  const nav = ROLE_NAV[accountType];
  const specs = nav.tabs;

  // Only the routes this role actually shows, in the order the role defines.
  const routes = specs
    .map((spec) => ({ spec, route: state.routes.find((r) => r.name === spec.key) }))
    .filter((entry): entry is { spec: (typeof specs)[number]; route: (typeof state.routes)[number] } =>
      Boolean(entry.route)
    );

  // The centre action splits the row in half, so it goes in the middle.
  const middle = nav.centre ? Math.ceil(routes.length / 2) : -1;

  const renderTab = (spec: { key: TabKey; label: string; icon: any; activeIcon: any }, routeKey: string, routeName: string) => {
    const index = state.routes.findIndex((r) => r.key === routeKey);
    const focused = state.index === index;

    const onPress = () => {
      const event = navigation.emit({ type: 'tabPress', target: routeKey, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) navigation.navigate(routeName);
    };

    return (
      <Pressable
        key={routeKey}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={spec.label}
        style={{ flex: 1, alignItems: 'center', gap: 3, paddingVertical: 2 }}
      >
        <Ionicons
          name={focused ? spec.activeIcon : spec.icon}
          size={23}
          color={focused ? colors.primary : colors.textSecondary}
        />
        <Text
          style={[typography.tiny, { color: focused ? colors.primary : colors.textSecondary }]}
          numberOfLines={1}
        >
          {spec.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor: colors.card,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        paddingTop: 10,
        paddingBottom: Math.max(insets.bottom, 10),
        paddingHorizontal: 6,
      }}
    >
      {routes.map((entry, i) => (
        <React.Fragment key={entry.route.key}>
          {i === middle && nav.centre && (
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Pressable
                onPress={() => router.push(nav.centre!.href as never)}
                accessibilityRole="button"
                accessibilityLabel={nav.centre.a11y}
                style={({ pressed }) => [
                  {
                    width: 56,
                    height: 56,
                    borderRadius: 20,
                    backgroundColor: colors.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                    // Lifts the button above the bar without changing its height.
                    marginTop: -26,
                    borderWidth: 4,
                    borderColor: colors.card,
                    transform: [{ scale: pressed ? 0.94 : 1 }],
                  },
                  Platform.OS === 'web' ? null : shadow.floating,
                ]}
              >
                <Ionicons name={nav.centre.icon} size={26} color={colors.textOnPrimary} />
              </Pressable>
              <Text style={[typography.tiny, { color: colors.textSecondary, marginTop: 4 }]}>
                {nav.centre.label}
              </Text>
            </View>
          )}
          {renderTab(entry.spec, entry.route.key, entry.route.name)}
        </React.Fragment>
      ))}
    </View>
  );
}
