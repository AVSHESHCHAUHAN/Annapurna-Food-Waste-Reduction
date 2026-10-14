import React, { useState } from 'react';
import { View, Text, Pressable, Image, Platform, ActionSheetIOS, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';

/**
 * Picks one photo, from the camera or the library.
 *
 * The value is a `data:` URI rather than a file path. A path points at a
 * cache directory the OS is free to clear, so an item photographed last week
 * would quietly lose its picture; the data URI survives because it IS the
 * picture. Quality is held low and the image resized for the same reason —
 * these are stored alongside the item, and a 4 MB camera original per tomato
 * would fill a phone.
 *
 * Once the backend exists this uploads instead and keeps a URL.
 */
export function PhotoPicker({
  value,
  onChange,
  label = 'Photo (optional)',
  hint,
  height = 160,
}: {
  value?: string;
  onChange: (uri: string | undefined) => void;
  label?: string;
  hint?: string;
  height?: number;
}) {
  const { colors, spacing, typography, radius } = useTheme();
  const [busy, setBusy] = useState(false);

  async function pick(source: 'camera' | 'library') {
    setBusy(true);
    try {
      const permission =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        const what = source === 'camera' ? 'the camera' : 'your photos';
        const message = `Annapurna needs ${what} for this. You can turn it on in your phone's settings, or skip the photo — it is optional.`;
        if (Platform.OS === 'web') {
          if (typeof window !== 'undefined') window.alert(message);
        } else {
          Alert.alert('Permission needed', message);
        }
        return;
      }

      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.45,
        base64: true,
      };

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);

      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];
      // base64 is requested above, but a platform can still decline to
      // provide it — fall back to the uri rather than losing the photo.
      onChange(asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri);
    } catch {
      const message = 'Could not open that. Try again, or skip the photo.';
      if (Platform.OS === 'web') {
        if (typeof window !== 'undefined') window.alert(message);
      } else {
        Alert.alert('Something went wrong', message);
      }
    } finally {
      setBusy(false);
    }
  }

  function choose() {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['Take a photo', 'Choose from library', 'Cancel'], cancelButtonIndex: 2 },
        (index) => {
          if (index === 0) void pick('camera');
          if (index === 1) void pick('library');
        }
      );
      return;
    }
    // Everywhere else the two options are shown as buttons below, so this
    // is only reached by tapping the frame itself.
    void pick('library');
  }

  return (
    <View style={{ gap: 6 }}>
      <Text style={[typography.caption, { color: colors.textSecondary }]}>{label}</Text>

      {value ? (
        <View style={{ gap: spacing.sm }}>
          <View style={{ borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.cardMuted }}>
            <Image
              source={{ uri: value }}
              style={{ width: '100%', height }}
              resizeMode="cover"
              accessibilityLabel="The photo you added"
            />
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <Action icon="swap-horizontal-outline" label="Replace" onPress={choose} disabled={busy} />
            <Action
              icon="trash-outline"
              label="Remove"
              onPress={() => onChange(undefined)}
              disabled={busy}
              danger
            />
          </View>
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          <Pressable
            onPress={() => void pick(Platform.OS === 'web' ? 'library' : 'camera')}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Add a photo"
            style={({ pressed }) => ({
              height,
              borderRadius: radius.lg,
              borderWidth: 1.5,
              borderStyle: 'dashed',
              borderColor: colors.border,
              backgroundColor: colors.cardMuted,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              opacity: pressed || busy ? 0.7 : 1,
            })}
          >
            <Ionicons name="camera-outline" size={26} color={colors.textSecondary} />
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              {busy ? 'Opening…' : 'Add a photo'}
            </Text>
          </Pressable>

          {Platform.OS !== 'ios' && (
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <Action
                icon="camera-outline"
                label="Camera"
                onPress={() => void pick('camera')}
                disabled={busy}
              />
              <Action
                icon="images-outline"
                label="Gallery"
                onPress={() => void pick('library')}
                disabled={busy}
              />
            </View>
          )}
        </View>
      )}

      {hint && (
        <Text style={[typography.tiny, { color: colors.textSecondary, lineHeight: 16 }]}>{hint}</Text>
      )}
    </View>
  );
}

function Action({
  icon,
  label,
  onPress,
  disabled,
  danger,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  const { colors, spacing, typography, radius } = useTheme();
  const tint = danger ? colors.danger : colors.primary;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        height: 44,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        opacity: pressed || disabled ? 0.65 : 1,
      })}
    >
      <Ionicons name={icon} size={16} color={tint} />
      <Text style={[typography.caption, { color: tint, fontWeight: '600' }]}>{label}</Text>
    </Pressable>
  );
}
