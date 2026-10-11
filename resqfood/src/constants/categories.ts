import { Ionicons } from '@expo/vector-icons';
import type { FoodCategory, StorageLocation } from '../types';

type IconName = keyof typeof Ionicons.glyphMap;

/**
 * One definition per food category, used by every screen that shows food —
 * so a tomato looks the same in the inventory, on the home screen and in a
 * marketplace listing.
 *
 * Colours are fixed hex rather than theme tokens because they identify a
 * category, not a state; they sit on a tinted chip that works in both
 * light and dark mode.
 */
export const CATEGORIES: Record<
  FoodCategory,
  { label: string; icon: IconName; color: string; tint: string }
> = {
  fruits: { label: 'Fruits', icon: 'nutrition', color: '#E11D48', tint: 'rgba(225, 29, 72, 0.12)' },
  vegetables: { label: 'Vegetables', icon: 'leaf', color: '#16A34A', tint: 'rgba(22, 163, 74, 0.12)' },
  dairy: { label: 'Dairy', icon: 'water', color: '#2563EB', tint: 'rgba(37, 99, 235, 0.12)' },
  grains: { label: 'Grains', icon: 'basket', color: '#CA8A04', tint: 'rgba(202, 138, 4, 0.14)' },
  snacks: { label: 'Snacks', icon: 'fast-food', color: '#EA580C', tint: 'rgba(234, 88, 12, 0.12)' },
  beverages: { label: 'Beverages', icon: 'cafe', color: '#7C3AED', tint: 'rgba(124, 58, 237, 0.12)' },
  frozen: { label: 'Frozen', icon: 'snow', color: '#0891B2', tint: 'rgba(8, 145, 178, 0.12)' },
  other: { label: 'Other', icon: 'ellipsis-horizontal', color: '#6B7280', tint: 'rgba(107, 114, 128, 0.12)' },
};

export const CATEGORY_ORDER: FoodCategory[] = [
  'fruits',
  'vegetables',
  'dairy',
  'grains',
  'snacks',
  'beverages',
  'frozen',
  'other',
];

export const STORAGE_LOCATIONS: Record<StorageLocation, { label: string; icon: IconName }> = {
  fridge: { label: 'Fridge', icon: 'thermometer-outline' },
  freezer: { label: 'Freezer', icon: 'snow-outline' },
  pantry: { label: 'Pantry', icon: 'file-tray-stacked-outline' },
  counter: { label: 'Counter', icon: 'home-outline' },
};

export const STORAGE_ORDER: StorageLocation[] = ['fridge', 'freezer', 'pantry', 'counter'];

/**
 * Rough storage guidance shown on the item detail screen. Deliberately
 * generic advice about keeping food well, never a claim about whether
 * something is still safe to eat — that call belongs to the packaging.
 */
export const STORAGE_TIPS: Partial<Record<FoodCategory, string>> = {
  fruits: 'Most fruit keeps longer refrigerated once ripe. Store bananas apart — they ripen everything nearby.',
  vegetables: 'Leafy greens last longer wrapped in a dry cloth in the fridge. Keep potatoes and onions dark and separate.',
  dairy: 'Keep in the coldest part of the fridge, not the door, where the temperature swings.',
  grains: 'An airtight container in a cool, dark cupboard keeps grains and flour dry.',
  frozen: 'Keep frozen solid. Once thawed, do not refreeze.',
};
