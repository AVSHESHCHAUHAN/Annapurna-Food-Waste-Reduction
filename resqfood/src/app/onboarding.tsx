import React, { useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  useWindowDimensions,
  Pressable,
  StyleSheet,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../theme/ThemeProvider';
import { Button } from '../components/ui/Button';
import {
  InventoryIllustration,
  ExpiryIllustration,
  ShareIllustration,
} from '../components/onboarding/Illustrations';
import { ONBOARDING_KEY } from '../constants/storageKeys';

const SLIDES = [
  {
    key: 'inventory',
    Illustration: InventoryIllustration,
    title: 'Know what you have',
    body: 'Keep your groceries organised in one place and never forget what is sitting in your kitchen.',
  },
  {
    key: 'expiry',
    Illustration: ExpiryIllustration,
    title: 'Never miss an expiry',
    body: 'Get a reminder before food reaches its date, while there is still time to cook or share it.',
  },
  {
    key: 'share',
    Illustration: ShareIllustration,
    title: 'Save more, waste less',
    body: 'Use, share or donate surplus food before it becomes waste — and see the difference it makes.',
  },
] as const;

export default function Onboarding() {
  const { colors, spacing, typography, radius } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  // A horizontal ScrollView sizes its content to the tallest child, so slides
  // hug their content instead of filling the screen. Measuring the pager once
  // and giving each slide that exact height is what makes the vertical
  // layout (illustration centred, copy pinned below) behave the same on
  // web and native.
  const [pagerHeight, setPagerHeight] = useState(0);

  const isLast = index === SLIDES.length - 1;

  const finish = useCallback(async () => {
    try {
      await AsyncStorage.setItem(ONBOARDING_KEY, 'true');
    } catch {
      // Not being able to remember this is harmless — worst case the user
      // sees onboarding once more. Never block them on it.
    }
    router.replace('/auth/login');
  }, []);

  const goNext = () => {
    if (isLast) return finish();
    const next = index + 1;
    // Set the index immediately rather than waiting for a scroll callback:
    // on web a programmatic scrollTo does not reliably fire momentum-end,
    // which would leave the dots and the button label a step behind.
    setIndex(next);
    scrollRef.current?.scrollTo({ x: width * next, animated: true });
  };

  // Covers manual swipes. Rounding the offset means it also self-corrects if
  // the two sources of truth ever drift apart.
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(e.nativeEvent.contentOffset.x / width);
    if (next !== index && next >= 0 && next < SLIDES.length) setIndex(next);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* Skip */}
      <View style={[styles.topBar, { paddingHorizontal: spacing.xl }]}>
        <Pressable
          onPress={finish}
          accessibilityRole="button"
          accessibilityLabel="Skip onboarding"
          hitSlop={12}
          style={{ padding: spacing.sm }}
        >
          <Text style={[typography.bodyStrong, { color: colors.textSecondary }]}>Skip</Text>
        </Pressable>
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        onMomentumScrollEnd={onScroll}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
        onLayout={(e) => setPagerHeight(e.nativeEvent.layout.height)}
      >
        {SLIDES.map((slide) => {
          const { Illustration } = slide;
          return (
            <View
              key={slide.key}
              style={{
                width,
                height: pagerHeight || undefined,
                alignItems: 'center',
                paddingHorizontal: spacing['2xl'],
              }}
            >
              <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <Illustration />
              </View>
              <View style={{ alignItems: 'center', paddingBottom: spacing['4xl'] }}>
                <Text style={[typography.h1, { color: colors.text, textAlign: 'center' }]}>
                  {slide.title}
                </Text>
                <Text
                  style={[
                    typography.body,
                    {
                      color: colors.textSecondary,
                      textAlign: 'center',
                      marginTop: spacing.md,
                      maxWidth: 330,
                    },
                  ]}
                >
                  {slide.body}
                </Text>
              </View>
            </View>
          );
        })}
      </ScrollView>

      {/* Progress dots */}
      <View style={[styles.dots, { marginBottom: spacing['2xl'] }]}>
        {SLIDES.map((s, i) => (
          <View
            key={s.key}
            style={{
              height: 7,
              width: i === index ? 26 : 7,
              borderRadius: radius.pill,
              backgroundColor: i === index ? colors.primary : colors.border,
            }}
          />
        ))}
      </View>

      <View style={{ paddingHorizontal: spacing['2xl'], paddingBottom: Math.max(insets.bottom, spacing.xl) }}>
        <Button
          label={isLast ? 'Get Started' : 'Next'}
          onPress={goNext}
          size="lg"
          fullWidth
          icon={isLast ? undefined : 'arrow-forward'}
          iconPosition="right"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: { flexDirection: 'row', justifyContent: 'flex-end', paddingTop: 4 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
});
