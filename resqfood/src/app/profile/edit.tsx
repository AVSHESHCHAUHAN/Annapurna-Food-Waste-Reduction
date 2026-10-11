import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/ui/Screen';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Banner } from '../../components/ui/Banner';
import { useAuthStore } from '../../store/authStore';
import { validateName, validatePhone } from '../../utils/validation';
import type { AccountType } from '../../types';

/**
 * Which extra field each account type gets.
 *
 * Same principle as the marketplace: one screen, and the difference between
 * a household, a restaurant and an NGO is a table rather than three files.
 */
const EXTRA_FIELD: Record<
  AccountType,
  { key: 'businessName' | 'registrationId'; label: string; placeholder: string; hint: string } | null
> = {
  consumer: null,
  business: {
    key: 'businessName',
    label: 'Business name',
    placeholder: 'Sharma Restaurant',
    hint: 'This is the name shown on every listing you put up.',
  },
  ngo: {
    key: 'registrationId',
    label: 'Registration number',
    placeholder: 'NGO-XXXX-000',
    hint: 'Shown to businesses when you claim a donation, so they know who is collecting.',
  },
};

export default function EditProfileScreen() {
  const { colors, spacing, typography, radius } = useTheme();
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const error = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);

  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const extra = EXTRA_FIELD[user?.accountType ?? 'consumer'];
  const [extraValue, setExtraValue] = useState(
    (extra && user ? (user[extra.key] as string | undefined) : '') ?? ''
  );
  const [errors, setErrors] = useState<{ name?: string; phone?: string }>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  if (!user) return null;

  async function onSave() {
    // Same validators the registration form uses, so a name that was fine on
    // sign-up cannot become invalid here.
    const next: typeof errors = {};
    const nameError = validateName(name);
    if (nameError) next.name = nameError;
    const phoneError = phone.trim() ? validatePhone(phone) : null;
    if (phoneError) next.phone = phoneError;
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    const ok = await updateProfile({
      name: name.trim(),
      phone: phone.trim() || undefined,
      ...(extra ? { [extra.key]: extraValue.trim() || undefined } : {}),
    });
    setBusy(false);

    if (ok) {
      setSaved(true);
      setTimeout(() => router.back(), 700);
    }
  }

  return (
    <Screen scroll avoidKeyboard>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingTop: spacing.lg,
          paddingBottom: spacing.xl,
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
        <Text style={[typography.h2, { color: colors.text, flex: 1 }]}>Edit profile</Text>
      </View>

      {error && (
        <View style={{ marginBottom: spacing.lg }}>
          <Banner tone="error" message={error} onDismiss={clearError} />
        </View>
      )}
      {saved && (
        <View style={{ marginBottom: spacing.lg }}>
          <Banner tone="success" message="Saved." />
        </View>
      )}

      <View style={{ gap: spacing.xl }}>
        <Input
          label="Name"
          value={name}
          onChangeText={(t) => {
            setName(t);
            if (errors.name) setErrors((e) => ({ ...e, name: undefined }));
          }}
          error={errors.name}
          icon="person-outline"
        />

        <Input
          label="Phone (optional)"
          value={phone}
          onChangeText={(t) => {
            setPhone(t);
            if (errors.phone) setErrors((e) => ({ ...e, phone: undefined }));
          }}
          error={errors.phone}
          keyboardType="phone-pad"
          icon="call-outline"
          hint="Shared with the other side only once a request is confirmed."
        />

        {extra && (
          <Input
            label={extra.label}
            placeholder={extra.placeholder}
            value={extraValue}
            onChangeText={setExtraValue}
            icon={extra.key === 'businessName' ? 'storefront-outline' : 'document-text-outline'}
            hint={extra.hint}
          />
        )}

        {/* Email is shown but not editable, and the screen says why. */}
        <View style={{ gap: 6 }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>Email</Text>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              height: 52,
              paddingHorizontal: spacing.lg,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.cardMuted,
            }}
          >
            <Ionicons name="mail-outline" size={18} color={colors.textSecondary} />
            {/* The row has a fixed height, so a long address must ellipsise
                rather than wrap and get clipped mid-glyph. */}
            <Text
              style={[typography.body, { color: colors.textSecondary, flex: 1 }]}
              numberOfLines={1}
            >
              {user.email}
            </Text>
            <Ionicons name="lock-closed-outline" size={15} color={colors.textSecondary} />
          </View>
          <Text style={[typography.tiny, { color: colors.textSecondary, lineHeight: 16 }]}>
            Changing your email means verifying the new one first, so it is handled separately
            rather than as a field you can overwrite here.
          </Text>
        </View>

        <Button
          label="Save changes"
          onPress={onSave}
          loading={busy}
          size="lg"
          fullWidth
          icon="checkmark"
        />
      </View>
    </Screen>
  );
}
