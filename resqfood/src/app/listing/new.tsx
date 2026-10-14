import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/ui/Screen';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Banner } from '../../components/ui/Banner';
import { Chip } from '../../components/ui/Chip';
import { PhotoPicker } from '../../components/ui/PhotoPicker';
import { useAuthStore } from '../../store/authStore';
import { useMarketplaceStore } from '../../store/marketplaceStore';
import { DEMO_USER_LOCATION } from '../../services/mock/mockMarketplace';
import { CATEGORIES, CATEGORY_ORDER } from '../../constants/categories';
import { FULFILMENT, LISTING_UNITS } from '../../constants/marketplace';
import { hoursFromNow } from '../../utils/dates';
import { unitSingular } from '../../utils/units';
import type { FoodCategory, Fulfilment, ListingKind } from '../../types';

/** How long the food stays collectable. Hours, because surplus does not keep. */
const WINDOWS = [
  { hours: 2, label: '2 hours' },
  { hours: 4, label: '4 hours' },
  { hours: 8, label: '8 hours' },
  { hours: 24, label: 'Tomorrow' },
];

type Errors = Partial<Record<'title' | 'quantity' | 'price' | 'area', string>>;

export default function NewListingScreen() {
  const { colors, spacing, typography, radius } = useTheme();
  const user = useAuthStore((s) => s.user);
  const create = useMarketplaceStore((s) => s.create);
  const storeError = useMarketplaceStore((s) => s.error);
  const clearError = useMarketplaceStore((s) => s.clearError);

  const [kind, setKind] = useState<ListingKind>('sale');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<FoodCategory>('other');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('portions');
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [fulfilment, setFulfilment] = useState<Fulfilment>('pickup');
  const [windowHours, setWindowHours] = useState(4);
  const [area, setArea] = useState('');
  const [imageUrl, setImageUrl] = useState<string | undefined>();
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  const isDonation = kind === 'donation';

  const discount = useMemo(() => {
    const p = Number(price);
    const o = Number(originalPrice);
    if (isDonation || !p || !o || o <= p) return null;
    return Math.round(((o - p) / o) * 100);
  }, [price, originalPrice, isDonation]);

  function validate(): boolean {
    const next: Errors = {};

    if (!title.trim()) next.title = 'Say what the food is.';
    else if (title.trim().length < 3) next.title = 'A bit more detail — three characters is not enough.';

    const q = Number(quantity);
    if (!quantity.trim()) next.quantity = 'How much is there?';
    else if (!Number.isFinite(q) || q <= 0) next.quantity = 'Quantity has to be a number above zero.';
    // People book whole units (plates, portions, kg), so the server takes whole numbers only.
    else if (!Number.isInteger(q)) next.quantity = 'Use a whole number.';

    if (!isDonation) {
      const p = Number(price);
      if (!price.trim()) next.price = 'Set a price, or switch to donating it.';
      else if (!Number.isFinite(p) || p < 0) next.price = 'Price has to be a number.';
      else if (originalPrice.trim() && Number(originalPrice) <= p) {
        next.price = 'The usual price should be higher than what you are asking now.';
      }
    }

    if (!area.trim()) next.area = 'Which area should people come to?';

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function onSubmit() {
    if (!user || !validate()) return;
    setBusy(true);

    const listing = await create(user, {
      title: title.trim(),
      description: description.trim() || undefined,
      category,
      quantity: Number(quantity),
      unit,
      kind,
      price: isDonation ? 0 : Number(price),
      originalPrice: !isDonation && originalPrice.trim() ? Number(originalPrice) : undefined,
      // Until location permission is wired up, a listing is placed at the
      // business's own coordinates. The area name is what people actually
      // navigate by, so that is what the card shows.
      location: DEMO_USER_LOCATION,
      area: area.trim(),
      fulfilment,
      imageUrl,
      availableUntil: hoursFromNow(windowHours),
    });

    setBusy(false);
    if (listing) router.replace('/(tabs)/discover');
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
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/discover'))}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{ width: 40, height: 40, justifyContent: 'center' }}
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={[typography.h2, { color: colors.text, flex: 1 }]}>List surplus food</Text>
      </View>

      {storeError && (
        <View style={{ marginBottom: spacing.lg }}>
          <Banner tone="error" message={storeError} onDismiss={clearError} />
        </View>
      )}

      <View style={{ gap: spacing.xl, paddingBottom: spacing['4xl'] }}>
        {/* Sell or donate — the decision everything else hangs off */}
        <View style={{ gap: spacing.md }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            WHAT ARE YOU DOING WITH IT?
          </Text>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            {(['sale', 'donation'] as ListingKind[]).map((k) => {
              const active = kind === k;
              const donation = k === 'donation';
              return (
                <Pressable
                  key={k}
                  onPress={() => setKind(k)}
                  accessibilityRole="button"
                  accessibilityLabel={donation ? 'Donate it, free for NGOs to collect' : 'Sell it cheap, discounted for households nearby'}
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => ({
                    flex: 1,
                    gap: 5,
                    padding: spacing.lg,
                    borderRadius: radius.lg,
                    borderWidth: active ? 2 : 1,
                    borderColor: active ? colors.primary : colors.border,
                    backgroundColor: active ? colors.primarySoft : colors.card,
                    opacity: pressed ? 0.9 : 1,
                  })}
                >
                  <Ionicons
                    name={donation ? 'heart' : 'pricetag'}
                    size={20}
                    color={active ? colors.primaryDark : colors.textSecondary}
                  />
                  <Text
                    style={[
                      typography.bodyStrong,
                      { color: active ? colors.primaryDark : colors.text },
                    ]}
                  >
                    {donation ? 'Donate it' : 'Sell it cheap'}
                  </Text>
                  <Text
                    style={[
                      typography.tiny,
                      { color: active ? colors.primaryDark : colors.textSecondary, lineHeight: 16 },
                    ]}
                  >
                    {donation ? 'Free for NGOs to collect' : 'Discounted for households nearby'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Input
          label="What is it?"
          placeholder="Dal makhani and rice"
          value={title}
          onChangeText={(t) => {
            setTitle(t);
            if (errors.title) setErrors((e) => ({ ...e, title: undefined }));
          }}
          error={errors.title}
          icon="fast-food-outline"
        />

        <Input
          label="Anything worth knowing? (optional)"
          placeholder="Made this morning, kept hot all day"
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={3}
          icon="create-outline"
        />

        {/* Category */}
        <View style={{ gap: spacing.md }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>CATEGORY</Text>
          <View style={{ height: 38 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                {CATEGORY_ORDER.map((c) => (
                  <Chip
                    key={c}
                    label={CATEGORIES[c].label}
                    icon={CATEGORIES[c].icon}
                    selected={category === c}
                    onPress={() => setCategory(c)}
                  />
                ))}
              </View>
            </ScrollView>
          </View>
        </View>

        {/* Quantity + unit */}
        <View style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}>
              <Input
                label="How much?"
                placeholder="8"
                value={quantity}
                onChangeText={(t) => {
                  setQuantity(t.replace(/[^0-9.]/g, ''));
                  if (errors.quantity) setErrors((e) => ({ ...e, quantity: undefined }));
                }}
                error={errors.quantity}
                keyboardType="numeric"
                icon="cube-outline"
              />
            </View>
          </View>
          <View style={{ height: 38 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                {LISTING_UNITS.map((u) => (
                  <Chip key={u} label={u} selected={unit === u} onPress={() => setUnit(u)} />
                ))}
              </View>
            </ScrollView>
          </View>
        </View>

        {/* Price — only when selling */}
        {!isDonation && (
          <View style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <View style={{ flex: 1 }}>
                <Input
                  label={`Your price per ${unitSingular(unit)}`}
                  placeholder="40"
                  value={price}
                  onChangeText={(t) => {
                    setPrice(t.replace(/[^0-9.]/g, ''));
                    if (errors.price) setErrors((e) => ({ ...e, price: undefined }));
                  }}
                  keyboardType="numeric"
                  icon="cash-outline"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Input
                  label="Usual price (optional)"
                  placeholder="160"
                  value={originalPrice}
                  onChangeText={(t) => {
                    setOriginalPrice(t.replace(/[^0-9.]/g, ''));
                    if (errors.price) setErrors((e) => ({ ...e, price: undefined }));
                  }}
                  keyboardType="numeric"
                  icon="pricetag-outline"
                />
              </View>
            </View>
            {errors.price ? (
              <Text style={[typography.caption, { color: colors.danger }]}>{errors.price}</Text>
            ) : discount !== null ? (
              <Text style={[typography.caption, { color: colors.success, fontWeight: '600' }]}>
                Shows as {discount}% off — that is what gets people to come.
              </Text>
            ) : null}
          </View>
        )}

        {/* Collection window */}
        <View style={{ gap: spacing.md }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            COLLECT WITHIN
          </Text>
          <View style={{ height: 38 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                {WINDOWS.map((w) => (
                  <Chip
                    key={w.hours}
                    label={w.label}
                    selected={windowHours === w.hours}
                    onPress={() => setWindowHours(w.hours)}
                  />
                ))}
              </View>
            </ScrollView>
          </View>
          <Text style={[typography.tiny, { color: colors.textSecondary }]}>
            The listing disappears when this runs out, so nobody turns up to food that has gone.
          </Text>
        </View>

        {/* Fulfilment */}
        <View style={{ gap: spacing.md }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>HOW DO THEY GET IT?</Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {(Object.keys(FULFILMENT) as Fulfilment[]).map((f) => (
              <Chip
                key={f}
                label={FULFILMENT[f].label}
                icon={FULFILMENT[f].icon}
                selected={fulfilment === f}
                onPress={() => setFulfilment(f)}
              />
            ))}
          </View>
        </View>

        <PhotoPicker
          value={imageUrl}
          onChange={setImageUrl}
          label="Photo of the food (optional)"
          hint="Listings with a photo get claimed faster — people can see what they are collecting."
        />

        <Input
          label="Area"
          placeholder="Ballabgarh"
          value={area}
          onChangeText={(t) => {
            setArea(t);
            if (errors.area) setErrors((e) => ({ ...e, area: undefined }));
          }}
          error={errors.area}
          icon="location-outline"
          hint="Shown on the listing. Your exact address is only shared once you confirm a request."
        />

        <Button
          label={isDonation ? 'Donate this food' : 'Put it up for sale'}
          onPress={onSubmit}
          loading={busy}
          size="lg"
          fullWidth
          icon={isDonation ? 'heart' : 'pricetag'}
        />
      </View>
    </Screen>
  );
}
