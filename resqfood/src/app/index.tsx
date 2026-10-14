import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing, AccessibilityInfo } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../theme/ThemeProvider';
import { LogoMark, Wordmark } from '../components/ui/Logo';
import { ONBOARDING_KEY } from '../constants/storageKeys';
import { useAuthStore } from '../store/authStore';

export default function SplashScreen() {
  const { colors, spacing, typography } = useTheme();

  const ringScale = useRef(new Animated.Value(0.4)).current;
  const ringSpin = useRef(new Animated.Value(0)).current;
  const markOpacity = useRef(new Animated.Value(0)).current;
  const wordShift = useRef(new Animated.Value(14)).current;
  const wordOpacity = useRef(new Animated.Value(0)).current;
  const taglineOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let cancelled = false;

    async function run() {
      // Respect the OS "reduce motion" setting — the brief asks for this
      // explicitly, and an animated splash is exactly what it targets.
      let reduceMotion = false;
      try {
        reduceMotion = await AccessibilityInfo.isReduceMotionEnabled();
      } catch {
        reduceMotion = false;
      }
      if (cancelled) return;

      if (reduceMotion) {
        ringScale.setValue(1);
        markOpacity.setValue(1);
        wordOpacity.setValue(1);
        wordShift.setValue(0);
        taglineOpacity.setValue(1);
      } else {
        Animated.sequence([
          Animated.parallel([
            Animated.timing(ringScale, {
              toValue: 1,
              duration: 620,
              easing: Easing.out(Easing.back(1.6)),
              useNativeDriver: true,
            }),
            Animated.timing(ringSpin, {
              toValue: 1,
              duration: 820,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.timing(markOpacity, {
              toValue: 1,
              duration: 420,
              useNativeDriver: true,
            }),
          ]),
          Animated.parallel([
            Animated.timing(wordOpacity, { toValue: 1, duration: 340, useNativeDriver: true }),
            Animated.timing(wordShift, {
              toValue: 0,
              duration: 380,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]),
          Animated.timing(taglineOpacity, { toValue: 1, duration: 320, useNativeDriver: true }),
        ]).start();
      }

      // Decide where to go while the animation plays.
      let seenOnboarding = false;
      try {
        seenOnboarding = (await AsyncStorage.getItem(ONBOARDING_KEY)) === 'true';
      } catch {
        seenOnboarding = false;
      }

      const hold = reduceMotion ? 450 : 2100;
      setTimeout(() => {
        if (cancelled) return;
        if (!seenOnboarding) {
          router.replace('/onboarding');
          return;
        }
        // A returning user goes straight into the app. The tabs layout is
        // the single place that verifies the session, so an expired token
        // still lands them on sign-in.
        const { user, initialising } = useAuthStore.getState();
        router.replace(user || initialising ? '/(tabs)' : '/auth/login');
      }, hold);
    }

    run();
    return () => {
      cancelled = true;
    };
  }, []);

  const spin = ringSpin.interpolate({ inputRange: [0, 1], outputRange: ['-120deg', '0deg'] });

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Animated.View
        style={{ opacity: markOpacity, transform: [{ scale: ringScale }, { rotate: spin }] }}
        accessibilityRole="image"
        accessibilityLabel="Annapurna"
      >
        <LogoMark size={104} />
      </Animated.View>

      <Animated.View
        style={{ opacity: wordOpacity, transform: [{ translateY: wordShift }], marginTop: spacing['2xl'] }}
      >
        <Wordmark size={36} />
      </Animated.View>

      <Animated.Text
        style={[
          typography.body,
          {
            opacity: taglineOpacity,
            color: colors.textSecondary,
            marginTop: spacing.sm,
            textAlign: 'center',
            paddingHorizontal: spacing['3xl'],
          },
        ]}
      >
        Save Food. Save Money. Save the Future.
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
