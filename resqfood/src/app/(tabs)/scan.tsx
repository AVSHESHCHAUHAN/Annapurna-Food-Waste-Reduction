import React from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';

type IconName = keyof typeof Ionicons.glyphMap;

const OPTIONS: {
  key: string;
  icon: IconName;
  title: string;
  description: string;
  route: string;
  primary?: boolean;
}[] = [
  {
    key: 'barcode',
    icon: 'barcode-outline',
    title: 'Scan a barcode',
    description: 'Point the camera at a packet. Looks it up in a real product database.',
    route: '/scan/barcode',
    primary: true,
  },
  {
    key: 'manual',
    icon: 'create-outline',
    title: 'Enter manually',
    description: 'Type it in yourself. Always available.',
    route: '/food/add',
  },
];

export default function ScanTab() {
  const { colors, spacing, typography, radius } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: insets.top + spacing.lg,
        paddingHorizontal: spacing['2xl'],
        paddingBottom: spacing['4xl'],
      }}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[typography.h1, { color: colors.text }]}>Add food</Text>
      <Text style={[typography.body, { color: colors.textSecondary, marginTop: 2 }]}>
        Four ways in. Pick whichever is quickest.
      </Text>

      <View style={{ gap: spacing.md, marginTop: spacing['2xl'] }}>
        {OPTIONS.map((option) => (
          <Pressable
            key={option.key}
            onPress={() => router.push(option.route as never)}
            accessibilityRole="button"
            accessibilityLabel={`${option.title}. ${option.description}`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.lg,
              padding: spacing.lg,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: option.primary ? colors.primary : colors.border,
              backgroundColor: option.primary ? colors.primarySoft : colors.card,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: radius.md,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: option.primary ? colors.primary : colors.cardMuted,
              }}
            >
              <Ionicons
                name={option.icon}
                size={23}
                color={option.primary ? colors.textOnPrimary : colors.primary}
              />
            </View>

            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>{option.title}</Text>
              <Text style={[typography.caption, { color: colors.textSecondary, lineHeight: 18 }]}>
                {option.description}
              </Text>
            </View>

            <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
          </Pressable>
        ))}
      </View>

      {/* Receipt and photo scanning need a paid vision service, whose key can
          never live inside the app — so they arrive with the backend rather
          than shipping as something that invents items. */}
      <View
        style={{
          flexDirection: 'row',
          gap: spacing.md,
          backgroundColor: colors.cardMuted,
          borderRadius: radius.lg,
          padding: spacing.lg,
          marginTop: spacing.xl,
        }}
      >
        <Ionicons name="construct-outline" size={18} color={colors.textSecondary} />
        <Text style={[typography.caption, { color: colors.textSecondary, flex: 1, lineHeight: 19 }]}>
          Receipt and photo scanning are being built. They need a service that reads images, which
          has to run on our server rather than in the app, so they arrive with the backend.
        </Text>
      </View>

      {/* What happens to a scan — stated before the camera is ever opened. */}
      <View
        style={{
          flexDirection: 'row',
          gap: spacing.md,
          backgroundColor: colors.cardMuted,
          borderRadius: radius.lg,
          padding: spacing.lg,
          marginTop: spacing.xl,
        }}
      >
        <Ionicons name="shield-checkmark-outline" size={18} color={colors.textSecondary} />
        <Text style={[typography.caption, { color: colors.textSecondary, flex: 1, lineHeight: 19 }]}>
          Barcodes are looked up in Open Food Facts, a free public database. Only the barcode is
          sent — never a photo, and never anything about your kitchen. Coverage is good for
          packaged goods and patchy for local brands, so some things will need typing in.
        </Text>
      </View>
    </ScrollView>
  );
}
