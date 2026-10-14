import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/ui/Screen';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Banner } from '../../components/ui/Banner';
import { SocialButton } from '../../components/ui/SocialButton';
import { LogoMark, Wordmark } from '../../components/ui/Logo';
import { useAuthStore } from '../../store/authStore';
import { validateEmail } from '../../utils/validation';
import { ENV } from '../../config/env';
import { DEMO_ACCOUNTS } from '../../services/mock/mockAuth';

export default function LoginScreen() {
  const { colors, spacing, typography, radius } = useTheme();
  const { login, signInWithGoogle, submitting, error, errorField, clearError } = useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const emailError = touched ? validateEmail(email) : null;
  const passwordError = touched && !password ? 'Enter your password' : null;

  async function onSubmit() {
    setTouched(true);
    clearError();
    if (validateEmail(email) || !password) return;

    const ok = await login(email, password);
    if (ok) router.replace('/(tabs)');
  }

  async function onGoogle() {
    setGoogleBusy(true);
    clearError();
    const ok = await signInWithGoogle();
    setGoogleBusy(false);
    if (ok) router.replace('/(tabs)');
  }

  function fillDemo(demoEmail: string, demoPassword: string) {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setTouched(false);
    clearError();
  }

  return (
    <Screen scroll avoidKeyboard>
      <View style={{ alignItems: 'center', paddingTop: spacing['3xl'], paddingBottom: spacing['2xl'] }}>
        <LogoMark size={64} />
        <View style={{ marginTop: spacing.md }}>
          <Wordmark size={24} />
        </View>
      </View>

      <Text style={[typography.h1, { color: colors.text }]}>Welcome back</Text>
      <Text style={[typography.body, { color: colors.textSecondary, marginTop: spacing.xs }]}>
        Sign in to pick up where you left off.
      </Text>

      <View style={{ gap: spacing.lg, marginTop: spacing['2xl'] }}>
        {error && <Banner tone="error" message={error} onDismiss={clearError} />}

        <Input
          label="Email"
          placeholder="you@example.com"
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            if (error) clearError();
          }}
          error={emailError}
          invalid={errorField === 'email'}
          icon="mail-outline"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
        />

        <Input
          label="Password"
          placeholder="Your password"
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            if (error) clearError();
          }}
          error={passwordError}
          invalid={errorField === 'password'}
          icon="lock-closed-outline"
          secure
          autoComplete="password"
          textContentType="password"
          onSubmitEditing={onSubmit}
          returnKeyType="go"
        />

        <Pressable
          onPress={() => router.push('/auth/forgot-password')}
          hitSlop={8}
          style={{ alignSelf: 'flex-end' }}
          accessibilityRole="button"
          accessibilityLabel="Forgot your password"
        >
          <Text style={[typography.caption, { color: colors.primary, fontWeight: '600' }]}>
            Forgot password?
          </Text>
        </Pressable>

        <Button label="Sign In" onPress={onSubmit} loading={submitting} size="lg" fullWidth />

        {/* Divider */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
          <Text style={[typography.caption, { color: colors.textSecondary }]}>or continue with</Text>
          <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
        </View>

        <View style={{ gap: spacing.md }}>
          {/* Google sign-in needs its native SDK and client IDs, which are not
              wired up yet: in live mode the button is shown disabled rather
              than failing. Demo mode keeps its mock sign-in. */}
          <SocialButton
            provider="google"
            label="Continue with Google"
            onPress={onGoogle}
            loading={googleBusy}
            disabled={submitting || !ENV.DEMO_MODE}
          />
          <SocialButton provider="apple" label="Continue with Apple" disabled />
        </View>

        {ENV.DEMO_MODE && (
          <View
            style={{
              backgroundColor: colors.cardMuted,
              borderRadius: radius.md,
              padding: spacing.lg,
              gap: spacing.md,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[typography.tiny, { color: colors.textSecondary, letterSpacing: 0.4 }]}>
                DEMO MODE — TAP AN ACCOUNT TO FILL IT IN
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
              {DEMO_ACCOUNTS.map((acc) => (
                <Pressable
                  key={acc.email}
                  onPress={() => fillDemo(acc.email, acc.password)}
                  accessibilityRole="button"
                  accessibilityLabel={`Use ${acc.label} demo account`}
                  style={({ pressed }) => ({
                    paddingVertical: 7,
                    paddingHorizontal: 14,
                    borderRadius: radius.pill,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.border,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Text style={[typography.caption, { color: colors.text, fontWeight: '600' }]}>
                    {acc.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
      </View>

      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 5,
          marginTop: spacing['2xl'],
        }}
      >
        <Text style={[typography.body, { color: colors.textSecondary }]}>New to Annapurna?</Text>
        <Pressable
          onPress={() => router.push('/auth/register')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Create account"
        >
          <Text style={[typography.bodyStrong, { color: colors.primary }]}>Create account</Text>
        </Pressable>
      </View>
    </Screen>
  );
}
