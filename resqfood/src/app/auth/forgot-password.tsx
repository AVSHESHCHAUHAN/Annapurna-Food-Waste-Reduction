import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/ui/Screen';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Banner } from '../../components/ui/Banner';
import { authApi } from '../../services/api/authApi';
import { validateEmail } from '../../utils/validation';

export default function ForgotPasswordScreen() {
  const { colors, spacing, typography, radius } = useTheme();

  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emailError = touched ? validateEmail(email) : null;

  async function onSubmit() {
    setTouched(true);
    setError(null);
    if (validateEmail(email)) return;

    setBusy(true);
    try {
      await authApi.requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError((err as Error).message ?? 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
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

      {sent ? (
        <View style={{ alignItems: 'center', paddingTop: spacing['3xl'] }}>
          <View
            style={{
              width: 76,
              height: 76,
              borderRadius: 38,
              backgroundColor: colors.primarySoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="mail-open-outline" size={34} color={colors.primary} />
          </View>

          <Text style={[typography.h1, { color: colors.text, marginTop: spacing.xl, textAlign: 'center' }]}>
            Check your inbox
          </Text>
          <Text
            style={[
              typography.body,
              {
                color: colors.textSecondary,
                textAlign: 'center',
                marginTop: spacing.sm,
                maxWidth: 320,
              },
            ]}
          >
            If an account exists for {email.trim()}, we've sent a link to reset your password.
          </Text>

          <View style={{ alignSelf: 'stretch', gap: spacing.md, marginTop: spacing['3xl'] }}>
            <Button label="Back to sign in" onPress={() => router.replace('/auth/login')} size="lg" fullWidth />
            <Button
              label="Use a different email"
              variant="ghost"
              size="lg"
              fullWidth
              onPress={() => {
                setSent(false);
                setTouched(false);
              }}
            />
          </View>
        </View>
      ) : (
        <>
          <Text style={[typography.h1, { color: colors.text }]}>Reset your password</Text>
          <Text style={[typography.body, { color: colors.textSecondary, marginTop: spacing.xs }]}>
            Enter the email you signed up with and we'll send you a reset link.
          </Text>

          <View style={{ gap: spacing.lg, marginTop: spacing['2xl'] }}>
            {error && <Banner tone="error" message={error} onDismiss={() => setError(null)} />}

            <Input
              label="Email"
              placeholder="you@example.com"
              value={email}
              onChangeText={(v) => {
                setEmail(v);
                if (error) setError(null);
              }}
              error={emailError}
              icon="mail-outline"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              onSubmitEditing={onSubmit}
              returnKeyType="go"
            />

            <Button label="Send reset link" onPress={onSubmit} loading={busy} size="lg" fullWidth />

            <View
              style={{
                flexDirection: 'row',
                gap: 10,
                backgroundColor: colors.cardMuted,
                borderRadius: radius.md,
                padding: spacing.lg,
              }}
            >
              <Ionicons name="shield-checkmark-outline" size={17} color={colors.textSecondary} />
              <Text style={[typography.caption, { color: colors.textSecondary, flex: 1, lineHeight: 18 }]}>
                For your security we show the same message whether or not an account exists for that
                address.
              </Text>
            </View>
          </View>
        </>
      )}
    </Screen>
  );
}
