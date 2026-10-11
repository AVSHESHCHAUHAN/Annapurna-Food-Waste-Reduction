import React, { useState } from 'react';
import { View, Text, Pressable, Switch, Platform, Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type ThemePreference } from '../../theme/ThemeProvider';
import { Screen } from '../../components/ui/Screen';
import { Chip } from '../../components/ui/Chip';
import { useSettingsStore, type NotificationPrefs } from '../../store/settingsStore';
import { useInventoryStore } from '../../store/inventoryStore';
import { useMarketplaceStore } from '../../store/marketplaceStore';
import { useAuthStore } from '../../store/authStore';
import { DEMO_KEY_PREFIXES } from '../../constants/storageKeys';
import { mockInventory } from '../../services/mock/mockInventory';
import { mockMarketplace } from '../../services/mock/mockMarketplace';
import { EXPIRY_LEAD_OPTIONS } from '../../utils/dates';
import { RADIUS_OPTIONS } from '../../utils/geo';
import { ENV } from '../../config/env';

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'light', label: 'Light', icon: 'sunny-outline' },
  { value: 'dark', label: 'Dark', icon: 'moon-outline' },
  { value: 'system', label: 'System', icon: 'phone-portrait-outline' },
];

const NOTIFICATION_ROWS: {
  key: keyof NotificationPrefs;
  label: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    key: 'expiry',
    label: 'Expiry alerts',
    description: 'When food in your kitchen is close to its date',
    icon: 'alarm-outline',
  },
  {
    key: 'marketplace',
    label: 'Requests',
    description: 'When a request you made is answered, or one comes in',
    icon: 'receipt-outline',
  },
  {
    key: 'donations',
    label: 'Donations nearby',
    description: 'When food is donated within your search radius',
    icon: 'heart-outline',
  },
];

export default function SettingsScreen() {
  const { colors, spacing, typography, radius, preference, setPreference } = useTheme();
  const user = useAuthStore((s) => s.user);
  const settings = useSettingsStore();
  const loadInventory = useInventoryStore((s) => s.load);
  const resetInventory = useInventoryStore((s) => s.reset);
  const loadMarket = useMarketplaceStore((s) => s.load);
  const resetMarket = useMarketplaceStore((s) => s.reset);
  const [resetting, setResetting] = useState(false);

  /**
   * Puts the demo back to how it arrived.
   *
   * Only demo keys are cleared — the session and the theme survive, so this
   * does not read as "the app logged me out and forgot everything".
   */
  async function resetDemoData() {
    setResetting(true);
    try {
      const keys = await AsyncStorage.getAllKeys();
      const demoKeys = keys.filter((k) => DEMO_KEY_PREFIXES.some((prefix) => k.startsWith(prefix)));
      await Promise.all(demoKeys.map((key) => AsyncStorage.removeItem(key)));
    } catch {
      // Nothing to clear, or storage is unavailable — reloading is still right.
    }

    // The services hold their own copy in memory; without this the cleared
    // storage is refilled from it on the next read.
    mockInventory.clear();
    mockMarketplace.clear();

    resetInventory();
    resetMarket();
    if (user) {
      await Promise.all([loadInventory(user.id), loadMarket(user.id)]);
    }
    setResetting(false);
    router.replace('/(tabs)');
  }

  function confirmReset() {
    const message =
      'Put the demo data back to how it started? Anything you added, used or requested in the demo is cleared. Your account and theme are kept.';

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(message)) void resetDemoData();
      return;
    }
    Alert.alert('Reset demo data', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset', style: 'destructive', onPress: () => void resetDemoData() },
    ]);
  }

  return (
    <Screen scroll>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingTop: spacing.lg,
          paddingBottom: spacing.lg,
        }}
      >
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{ width: 40, height: 40, justifyContent: 'center' }}
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={[typography.h2, { color: colors.text, flex: 1 }]}>Settings</Text>
      </View>

      <View style={{ gap: spacing['2xl'], paddingBottom: spacing['4xl'] }}>
        {/* Expiry lead time — changes what the whole app calls "needs using" */}
        <Section
          title="WARN ME THIS FAR AHEAD"
          footer={`Food is marked as needing using ${settings.expiryLeadDays} ${
            settings.expiryLeadDays === 1 ? 'day' : 'days'
          } before its date. This changes the badges and counts everywhere in the app, not just the alerts.`}
        >
          <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
            {EXPIRY_LEAD_OPTIONS.map((days) => (
              <Chip
                key={days}
                label={days === 1 ? '1 day' : `${days} days`}
                selected={settings.expiryLeadDays === days}
                onPress={() => settings.setExpiryLead(days)}
              />
            ))}
          </View>
        </Section>

        {/* Search radius */}
        <Section
          title="SEARCH THIS FAR FOR FOOD"
          footer="Discover opens at this distance. You can still widen or narrow it while browsing."
        >
          <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
            {RADIUS_OPTIONS.map((km) => (
              <Chip
                key={km}
                label={`${km} km`}
                selected={settings.searchRadiusKm === km}
                onPress={() => settings.setRadius(km)}
              />
            ))}
          </View>
        </Section>

        {/* Notifications */}
        <Section
          title="NOTIFICATIONS"
          footer="These control what shows up in your notifications. Push notifications to your phone arrive with the real backend — nothing here promises a notification the app cannot send yet."
        >
          <View
            style={{
              backgroundColor: colors.card,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              overflow: 'hidden',
            }}
          >
            {NOTIFICATION_ROWS.map((row, i) => (
              <View
                key={row.key}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  padding: spacing.lg,
                  borderTopWidth: i === 0 ? 0 : 1,
                  borderTopColor: colors.border,
                }}
              >
                <Ionicons name={row.icon} size={19} color={colors.textSecondary} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[typography.body, { color: colors.text }]}>{row.label}</Text>
                  <Text style={[typography.tiny, { color: colors.textSecondary, lineHeight: 16 }]}>
                    {row.description}
                  </Text>
                </View>
                <Switch
                  value={settings.notifications[row.key]}
                  onValueChange={() => settings.toggleNotification(row.key)}
                  accessibilityLabel={row.label}
                  trackColor={{ true: colors.primary, false: colors.border }}
                  thumbColor={Platform.OS === 'android' ? colors.card : undefined}
                />
              </View>
            ))}
          </View>
        </Section>

        {/* Appearance */}
        <Section title="APPEARANCE">
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {THEME_OPTIONS.map((option) => {
              const selected = preference === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => setPreference(option.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${option.label} theme`}
                  style={({ pressed }) => ({
                    flex: 1,
                    alignItems: 'center',
                    gap: 6,
                    paddingVertical: spacing.lg,
                    borderRadius: radius.md,
                    borderWidth: 1.5,
                    borderColor: selected ? colors.primary : colors.border,
                    backgroundColor: selected ? colors.primarySoft : colors.card,
                    opacity: pressed ? 0.85 : 1,
                  })}
                >
                  <Ionicons
                    name={option.icon}
                    size={19}
                    color={selected ? colors.primary : colors.textSecondary}
                  />
                  <Text
                    style={[
                      typography.caption,
                      { color: selected ? colors.primary : colors.text, fontWeight: '600' },
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Section>

        {/* Data */}
        <Section title="DATA">
          <View style={{ gap: spacing.md }}>
            <Row
              icon="refresh-outline"
              label={resetting ? 'Resetting…' : 'Reset demo data'}
              description="Put the sample kitchen and listings back to how they started"
              onPress={resetting ? undefined : confirmReset}
              tone="danger"
            />
            <Row
              icon="reload-outline"
              label="Reset preferences"
              description="Back to the defaults on this screen"
              onPress={() => settings.resetAll()}
            />
          </View>
        </Section>

        {/* What mode the app is actually in — stated, not hidden */}
        <View
          style={{
            flexDirection: 'row',
            gap: spacing.md,
            backgroundColor: colors.cardMuted,
            borderRadius: radius.lg,
            padding: spacing.lg,
          }}
        >
          <Ionicons
            name={ENV.DEMO_MODE ? 'flask-outline' : 'cloud-done-outline'}
            size={18}
            color={colors.textSecondary}
          />
          <Text style={[typography.caption, { color: colors.textSecondary, flex: 1, lineHeight: 19 }]}>
            {ENV.DEMO_MODE
              ? 'Demo mode. Everything is worked out on your device and stored only on it — no account data leaves this phone, and no server is involved.'
              : 'Connected to the ResQFood backend. Your data syncs to your account.'}
          </Text>
        </View>
      </View>
    </Screen>
  );
}

function Section({
  title,
  footer,
  children,
}: {
  title: string;
  footer?: string;
  children: React.ReactNode;
}) {
  const { colors, spacing, typography } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <Text style={[typography.caption, { color: colors.textSecondary }]}>{title}</Text>
      {children}
      {footer && (
        <Text style={[typography.tiny, { color: colors.textSecondary, lineHeight: 16 }]}>
          {footer}
        </Text>
      )}
    </View>
  );
}

function Row({
  icon,
  label,
  description,
  onPress,
  tone,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  description: string;
  onPress?: () => void;
  tone?: 'danger';
}) {
  const { colors, spacing, typography, radius } = useTheme();
  const accent = tone === 'danger' ? colors.danger : colors.text;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        backgroundColor: colors.card,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.lg,
        opacity: pressed || !onPress ? 0.7 : 1,
      })}
    >
      <Ionicons name={icon} size={19} color={accent} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[typography.body, { color: accent }]}>{label}</Text>
        <Text style={[typography.tiny, { color: colors.textSecondary, lineHeight: 16 }]}>
          {description}
        </Text>
      </View>
    </Pressable>
  );
}
