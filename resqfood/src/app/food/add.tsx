import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/ui/Screen';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { PhotoPicker } from '../../components/ui/PhotoPicker';
import { Banner } from '../../components/ui/Banner';
import { Chip } from '../../components/ui/Chip';
import { DateField } from '../../components/ui/DateField';
import { useAuthStore } from '../../store/authStore';
import { useInventoryStore } from '../../store/inventoryStore';
import { CATEGORIES, CATEGORY_ORDER, STORAGE_LOCATIONS, STORAGE_ORDER } from '../../constants/categories';
import { daysFromNow, daysUntil } from '../../utils/dates';
import type { FoodCategory, StorageLocation } from '../../types';

const EXPIRY_PRESETS = [
  { label: 'Today', days: 0 },
  { label: 'Tomorrow', days: 1 },
  { label: '3 days', days: 3 },
  { label: '1 week', days: 7 },
  { label: '2 weeks', days: 14 },
  { label: '1 month', days: 30 },
  { label: '3 months', days: 90 },
  { label: '6 months', days: 180 },
  { label: '1 year', days: 365 },
];

const PURCHASE_PRESETS = [
  { label: 'Today', days: 0 },
  { label: 'Yesterday', days: -1 },
  { label: '3 days ago', days: -3 },
  { label: 'A week ago', days: -7 },
];

const UNITS = ['pcs', 'g', 'kg', 'ml', 'L', 'pack', 'loaf'];

export default function AddFoodScreen() {
  const { colors, spacing, typography, radius } = useTheme();
  const user = useAuthStore((s) => s.user);
  const addItem = useInventoryStore((s) => s.add);

  /**
   * The barcode scanner hands this screen a prefilled draft through route
   * params rather than duplicating the form — one form, one set of
   * validation rules, whichever way the item was started.
   */
  const params = useLocalSearchParams<{
    name?: string;
    category?: string;
    quantity?: string;
    unit?: string;
    shelfLife?: string;
    barcode?: string;
  }>();

  const prefilledFromScan = Boolean(params.name || params.barcode);
  const presetCategory = (
    params.category && params.category in CATEGORIES ? params.category : 'vegetables'
  ) as FoodCategory;
  const presetShelfLife = Number(params.shelfLife);

  const [name, setName] = useState(params.name ?? '');
  const [category, setCategory] = useState<FoodCategory>(presetCategory);
  const [quantity, setQuantity] = useState(params.quantity ?? '1');
  const [unit, setUnit] = useState(params.unit ?? 'pcs');
  const [purchaseDate, setPurchaseDate] = useState(daysFromNow(0));
  const [expiryDate, setExpiryDate] = useState(
    daysFromNow(Number.isFinite(presetShelfLife) && presetShelfLife > 0 ? presetShelfLife : 7)
  );
  /**
   * A barcode carries no expiry date, so after a scan the date above is only
   * a guess from the category. Packaged food usually lasts months, not the
   * guess, so a scanned item cannot be saved until the user has picked or
   * typed the date printed on the pack.
   */
  const [expiryConfirmed, setExpiryConfirmed] = useState(!prefilledFromScan);
  function chooseExpiry(iso: string) {
    setExpiryDate(iso);
    setExpiryConfirmed(true);
  }
  const [storageLocation, setStorageLocation] = useState<StorageLocation>(
    presetCategory === 'frozen' ? 'freezer' : 'fridge'
  );
  const [price, setPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [imageUrl, setImageUrl] = useState<string | undefined>();

  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const quantityNumber = Number(quantity);
  const errors = {
    name: !name.trim() ? 'Give the item a name' : null,
    quantity:
      !quantity.trim() || Number.isNaN(quantityNumber) || quantityNumber <= 0
        ? 'Enter a quantity above zero'
        : null,
    price: price.trim() && (Number.isNaN(Number(price)) || Number(price) < 0) ? 'Enter a valid price' : null,
    expiry: !expiryConfirmed
      ? 'Check the date printed on the pack, then pick or type it'
      : daysUntil(expiryDate) < daysUntil(purchaseDate)
        ? 'The expiry date cannot be before the purchase date'
        : null,
  };
  const hasErrors = Object.values(errors).some(Boolean);

  async function onSave() {
    setTouched(true);
    setError(null);
    if (hasErrors || !user) return;

    setSaving(true);
    const created = await addItem(user.id, {
      name: name.trim(),
      category,
      quantity: quantityNumber,
      unit,
      purchaseDate,
      expiryDate,
      storageLocation,
      price: price.trim() ? Number(price) : undefined,
      notes: notes.trim() || undefined,
      imageUrl,
      barcode: params.barcode,
    });
    setSaving(false);

    if (created) router.back();
    else setError('Could not save that item. Please try again.');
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
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{ width: 40, height: 40, justifyContent: 'center' }}
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={[typography.h2, { color: colors.text }]}>Add food</Text>
      </View>

      <View style={{ gap: spacing.xl }}>
        {error && <Banner tone="error" message={error} onDismiss={() => setError(null)} />}

        {prefilledFromScan ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              backgroundColor: colors.primarySoft,
              borderRadius: radius.md,
              padding: spacing.lg,
            }}
          >
            <Ionicons name="barcode-outline" size={20} color={colors.primaryDark} />
            <Text style={[typography.caption, { color: colors.primaryDark, flex: 1, lineHeight: 18 }]}>
              Filled in from the scan. A barcode does not include the expiry date — pick the date
              printed on the pack below.
            </Text>
          </View>
        ) : (
          <Pressable
            onPress={() => router.replace('/scan/barcode')}
            accessibilityRole="button"
            accessibilityLabel="Scan a barcode instead"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              backgroundColor: colors.cardMuted,
              borderRadius: radius.md,
              padding: spacing.lg,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <Ionicons name="scan-outline" size={20} color={colors.primary} />
            <Text style={[typography.caption, { color: colors.text, flex: 1, lineHeight: 18 }]}>
              Got a barcode? Scan it and we'll fill this in for you.
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
          </Pressable>
        )}

        <Input
          label="Item name"
          placeholder="e.g. Milk"
          value={name}
          onChangeText={setName}
          error={touched ? errors.name : null}
          icon="pricetag-outline"
          autoFocus
        />

        {/* Category */}
        <View style={{ gap: 8 }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>Category</Text>
          {/* Fixed height: a horizontal ScrollView has no intrinsic height. */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ height: 36 }}
            contentContainerStyle={{ gap: spacing.sm }}
          >
            {CATEGORY_ORDER.map((c) => (
              <Chip
                key={c}
                label={CATEGORIES[c].label}
                icon={CATEGORIES[c].icon}
                selected={category === c}
                onPress={() => setCategory(c)}
              />
            ))}
          </ScrollView>
        </View>

        {/* Quantity + unit */}
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Input
              label="Quantity"
              placeholder="1"
              value={quantity}
              onChangeText={setQuantity}
              error={touched ? errors.quantity : null}
              keyboardType="numeric"
              icon="cube-outline"
            />
          </View>
          <View style={{ flex: 1.3, gap: 8 }}>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>Unit</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.sm, alignItems: 'center' }}
              style={{ height: 52 }}
            >
              {UNITS.map((u) => (
                <Chip key={u} label={u} selected={unit === u} onPress={() => setUnit(u)} />
              ))}
            </ScrollView>
          </View>
        </View>

        <DateField
          label="Best before / expiry"
          value={expiryDate}
          onChange={chooseExpiry}
          presets={EXPIRY_PRESETS}
          suggested={!expiryConfirmed}
          error={touched ? errors.expiry : null}
        />

        <DateField
          label="Purchased on"
          value={purchaseDate}
          onChange={setPurchaseDate}
          presets={PURCHASE_PRESETS}
        />

        {/* Storage */}
        <View style={{ gap: 8 }}>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>Stored in</Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
            {STORAGE_ORDER.map((s) => (
              <Chip
                key={s}
                label={STORAGE_LOCATIONS[s].label}
                icon={STORAGE_LOCATIONS[s].icon}
                selected={storageLocation === s}
                onPress={() => setStorageLocation(s)}
              />
            ))}
          </View>
        </View>

        <Input
          label="Price (optional)"
          placeholder="What it cost, in ₹"
          value={price}
          onChangeText={setPrice}
          error={touched ? errors.price : null}
          hint={!touched ? 'Used to work out how much you save' : undefined}
          keyboardType="numeric"
          icon="cash-outline"
        />

        <PhotoPicker
          value={imageUrl}
          onChange={setImageUrl}
          hint="Useful for leftovers and anything out of its packet, where a name alone does not tell you what it was."
        />

        <Input
          label="Notes (optional)"
          placeholder="e.g. for Sunday's curry"
          value={notes}
          onChangeText={setNotes}
          icon="create-outline"
        />

        <Button label="Save food" onPress={onSave} loading={saving} size="lg" fullWidth icon="checkmark" />
      </View>
    </Screen>
  );
}
