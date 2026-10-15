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
import {
  validateName,
  validateEmail,
  validatePhone,
  validatePassword,
  validateConfirmPassword,
  passwordStrength,
} from '../../utils/validation';
import { ACCOUNT_EXTRA_FIELD } from '../../constants/accountFields';
import type { AccountType } from '../../types';

const ACCOUNT_TYPES: {
  value: AccountType;
  label: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    value: 'consumer',
    label: 'Personal',
    description: 'Track your groceries and reduce waste at home',
    icon: 'home-outline',
  },
  {
    value: 'business',
    label: 'Business',
    description: 'List surplus food from your restaurant, café or store',
    icon: 'storefront-outline',
  },
  {
    value: 'ngo',
    label: 'NGO',
    description: 'Collect donated surplus food for your community',
    icon: 'people-outline',
  },
];

export default function RegisterScreen() {
  const { colors, spacing, typography, radius } = useTheme();
  const { register, submitting, error, errorField, clearError } = useAuthStore();

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    extra: '',
  });
  const [accountType, setAccountType] = useState<AccountType>('consumer');
  // Business name for a business, registration number for an NGO, nothing
  // for a household. The server refuses a business account without a name.
  const extraField = ACCOUNT_EXTRA_FIELD[accountType];
  const [touched, setTouched] = useState(false);

  const set = (key: keyof typeof form) => (value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (error) clearError();
  };

  const errors = {
    name: validateName(form.name),
    email: validateEmail(form.email),
    phone: validatePhone(form.phone),
    password: validatePassword(form.password),
    confirmPassword: validateConfirmPassword(form.password, form.confirmPassword),
    extra:
      extraField?.required && !form.extra.trim() ? `Enter your ${extraField.label.toLowerCase()}` : null,
  };
  const hasErrors = Object.values(errors).some(Boolean);
  const strength = passwordStrength(form.password);

  async function onSubmit() {
    setTouched(true);
    clearError();
    if (hasErrors) return;

    const ok = await register({
      name: form.name,
      email: form.email,
      phone: form.phone,
      password: form.password,
      accountType,
      ...(extraField && form.extra.trim() ? { [extraField.key]: form.extra.trim() } : {}),
    });
    if (ok) router.replace('/(tabs)');
  }

  return (
    <Screen scroll avoidKeyboard>
      <View style={{ paddingTop: spacing.lg, paddingBottom: spacing.xl }}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{ width: 40, height: 40, justifyContent: 'center' }}
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
      </View>

      <Text style={[typography.h1, { color: colors.text }]}>Create your account</Text>
      <Text style={[typography.body, { color: colors.textSecondary, marginTop: spacing.xs }]}>
        Start saving food in a couple of minutes.
      </Text>

      {/* Account type */}
      <Text style={[typography.caption, { color: colors.textSecondary, marginTop: spacing['2xl'] }]}>
        I'm signing up as
      </Text>
      <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
        {ACCOUNT_TYPES.map((type) => {
          const selected = accountType === type.value;
          return (
            <Pressable
              key={type.value}
              onPress={() => {
                // The extra field means something different per type: never
                // send a business name as an NGO registration number.
                if (type.value !== accountType) setForm((f) => ({ ...f, extra: '' }));
                setAccountType(type.value);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${type.label}. ${type.description}`}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                padding: spacing.lg,
                borderRadius: radius.md,
                borderWidth: 1.5,
                borderColor: selected ? colors.primary : colors.border,
                backgroundColor: selected ? colors.primarySoft : colors.card,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: radius.sm,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: selected ? colors.primary : colors.cardMuted,
                }}
              >
                <Ionicons
                  name={type.icon}
                  size={19}
                  color={selected ? colors.textOnPrimary : colors.textSecondary}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[typography.bodyStrong, { color: colors.text }]}>{type.label}</Text>
                <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 1 }]}>
                  {type.description}
                </Text>
              </View>
              <Ionicons
                name={selected ? 'radio-button-on' : 'radio-button-off'}
                size={19}
                color={selected ? colors.primary : colors.border}
              />
            </Pressable>
          );
        })}
      </View>

      <View style={{ gap: spacing.lg, marginTop: spacing['2xl'] }}>
        {error && <Banner tone="error" message={error} onDismiss={clearError} />}

        <Input
          label="Full name"
          placeholder="Your name"
          value={form.name}
          onChangeText={set('name')}
          error={touched ? errors.name : null}
          icon="person-outline"
          autoComplete="name"
        />

        {extraField && (
          <Input
            label={extraField.label}
            placeholder={extraField.placeholder}
            value={form.extra}
            onChangeText={set('extra')}
            error={touched ? errors.extra : null}
            invalid={errorField === extraField.key}
            icon={extraField.key === 'businessName' ? 'storefront-outline' : 'document-text-outline'}
            hint={extraField.hint}
          />
        )}

        <Input
          label="Email"
          placeholder="you@example.com"
          value={form.email}
          onChangeText={set('email')}
          error={touched ? errors.email : null}
          invalid={errorField === 'email'}
          icon="mail-outline"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
        />

        <Input
          label="Phone"
          placeholder="10-digit mobile number"
          value={form.phone}
          onChangeText={set('phone')}
          error={touched ? errors.phone : null}
          icon="call-outline"
          keyboardType="phone-pad"
          autoComplete="tel"
          maxLength={14}
        />

        <View style={{ gap: 6 }}>
          <Input
            label="Password"
            placeholder="At least 8 characters"
            value={form.password}
            onChangeText={set('password')}
            error={touched ? errors.password : null}
            hint={!touched ? 'Use 8+ characters with a letter and a number' : undefined}
            icon="lock-closed-outline"
            secure
            autoComplete="new-password"
          />
          {form.password.length > 0 && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', gap: 4, flex: 1 }}>
                {[1, 2, 3].map((step) => (
                  <View
                    key={step}
                    style={{
                      flex: 1,
                      height: 4,
                      borderRadius: 2,
                      backgroundColor:
                        strength.score >= step
                          ? strength.score === 1
                            ? colors.danger
                            : strength.score === 2
                              ? colors.warning
                              : colors.success
                          : colors.border,
                    }}
                  />
                ))}
              </View>
              <Text style={[typography.tiny, { color: colors.textSecondary }]}>{strength.label}</Text>
            </View>
          )}
        </View>

        <Input
          label="Confirm password"
          placeholder="Re-enter your password"
          value={form.confirmPassword}
          onChangeText={set('confirmPassword')}
          error={touched ? errors.confirmPassword : null}
          icon="lock-closed-outline"
          secure
          autoComplete="new-password"
          onSubmitEditing={onSubmit}
          returnKeyType="go"
        />

        <Button label="Create Account" onPress={onSubmit} loading={submitting} size="lg" fullWidth />

        <Text
          style={[
            typography.caption,
            { color: colors.textSecondary, textAlign: 'center', lineHeight: 18 },
          ]}
        >
          By creating an account you agree to our Terms of Service and Privacy Policy.
        </Text>
      </View>

      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 5,
          marginTop: spacing.xl,
        }}
      >
        <Text style={[typography.body, { color: colors.textSecondary }]}>Already have an account?</Text>
        <Pressable
          onPress={() => router.replace('/auth/login')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Sign in instead"
        >
          <Text style={[typography.bodyStrong, { color: colors.primary }]}>Sign in</Text>
        </Pressable>
      </View>
    </Screen>
  );
}
