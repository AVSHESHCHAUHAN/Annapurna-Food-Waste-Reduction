import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/ui/Screen';
import { ENV } from '../../config/env';

/**
 * What the app holds, in plain words.
 *
 * Written from what the code actually does rather than from a template. If a
 * line here stops being true, the line is the bug.
 */
const SECTIONS: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
}[] = [
  {
    icon: 'basket-outline',
    title: 'Your food',
    body: 'What you add to your kitchen, its dates and prices, and whether you used or binned it. This is what the impact figures are worked out from — there is no second copy anywhere and nothing is inferred from it.',
  },
  {
    icon: 'location-outline',
    title: 'Where you are',
    body: 'Used to work out how far away a listing is, and nothing else. It is never attached to a listing you browse, never shared with a business unless you request their food, and never stored as a history of where you have been.',
  },
  {
    icon: 'camera-outline',
    title: 'Photos you scan',
    body: 'A barcode, receipt or photo is sent to Annapurna’s own backend, which asks the recognition service on your behalf. The image never goes to a third party straight from your phone, and no provider key is inside the app.',
  },
  {
    icon: 'sparkles-outline',
    title: 'What you ask Annapurna AI',
    body: 'In demo mode the answers are worked out on your device and nothing is sent anywhere. With a real model connected, your question and a trimmed list of what is in your kitchen are sent to answer it — your name, email and location are not.',
  },
  {
    icon: 'people-outline',
    title: 'What other people see',
    body: 'Your name and area, once you request food from someone or they request yours. Your phone number is shared only after a request is confirmed. Nobody browsing the marketplace can see what is in your kitchen.',
  },
  {
    icon: 'key-outline',
    title: 'Your password',
    body: 'Never stored in the app. Your session is held in the device keychain on Android and iOS — on the web it falls back to browser storage, which is weaker, which is why web sessions are short-lived.',
  },
];

export default function PrivacyScreen() {
  const { colors, spacing, typography, radius } = useTheme();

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
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{ width: 40, height: 40, justifyContent: 'center' }}
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[typography.h2, { color: colors.text }]}>Privacy & data</Text>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            What this app holds, and what it does not
          </Text>
        </View>
      </View>

      {ENV.DEMO_MODE && (
        <View
          style={{
            flexDirection: 'row',
            gap: spacing.md,
            backgroundColor: colors.primarySoft,
            borderRadius: radius.lg,
            padding: spacing.lg,
            marginBottom: spacing.xl,
          }}
        >
          <Ionicons name="flask-outline" size={18} color={colors.primaryDark} />
          <Text style={[typography.caption, { color: colors.primaryDark, flex: 1, lineHeight: 19 }]}>
            Right now the app is in demo mode: everything below describes the real thing, but no
            server is involved yet and nothing at all leaves this device.
          </Text>
        </View>
      )}

      <View style={{ gap: spacing.lg, paddingBottom: spacing['2xl'] }}>
        {SECTIONS.map((section) => (
          <View
            key={section.title}
            style={{
              flexDirection: 'row',
              gap: spacing.md,
              backgroundColor: colors.card,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.lg,
            }}
          >
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: radius.md,
                backgroundColor: colors.cardMuted,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name={section.icon} size={17} color={colors.textSecondary} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>{section.title}</Text>
              <Text style={[typography.caption, { color: colors.textSecondary, lineHeight: 19 }]}>
                {section.body}
              </Text>
            </View>
          </View>
        ))}

        <View
          style={{
            flexDirection: 'row',
            gap: spacing.md,
            backgroundColor: colors.cardMuted,
            borderRadius: radius.lg,
            padding: spacing.lg,
          }}
        >
          <Ionicons name="trash-outline" size={18} color={colors.textSecondary} />
          <Text style={[typography.caption, { color: colors.textSecondary, flex: 1, lineHeight: 19 }]}>
            You can clear everything the demo holds from Settings → Reset demo data. Deleting a real
            account removes your kitchen and your history with it; listings other people already
            collected stay in their own records.
          </Text>
        </View>
      </View>
    </Screen>
  );
}
