import React, { useCallback, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, Platform, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/ThemeProvider';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ScanFrame } from '../../components/scan/ScanFrame';
import { PermissionGate } from '../../components/scan/PermissionGate';
import { scannerApi } from '../../services/api/scannerApi';
import { SAMPLE_BARCODES, UNKNOWN_BARCODE } from '../../constants/sampleBarcodes';
import { ENV } from '../../config/env';
import { CATEGORIES } from '../../constants/categories';
import type { ScannedProduct } from '../../types';

type Phase = 'scanning' | 'looking-up' | 'found' | 'not-found';

export default function BarcodeScanScreen() {
  const { colors, spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();

  const [phase, setPhase] = useState<Phase>('scanning');
  const [product, setProduct] = useState<ScannedProduct | null>(null);
  const [lastCode, setLastCode] = useState('');

  const lookup = useCallback(async (code: string) => {
    setLastCode(code);
    setPhase('looking-up');
    try {
      const found = await scannerApi.lookupBarcode(code);
      setProduct(found);
      setPhase('found');
    } catch {
      setProduct(null);
      setPhase('not-found');
    }
  }, []);

  // The camera fires continuously while a barcode is in view, so ignore
  // everything after the first hit until the user chooses what to do.
  const onBarcodeScanned = useCallback(
    (result: BarcodeScanningResult) => {
      if (phase !== 'scanning') return;
      lookup(result.data);
    },
    [phase, lookup]
  );

  function useThisProduct() {
    if (!product) return;
    // Hand the validated add form a prefilled draft rather than duplicating it.
    router.replace({
      pathname: '/food/add',
      params: {
        name: product.brand ? `${product.name} (${product.brand})` : product.name,
        category: product.category,
        quantity: String(product.quantity),
        unit: product.unit,
        shelfLife: String(product.suggestedShelfLifeDays),
        barcode: product.barcode,
      },
    });
  }

  function enterManually() {
    router.replace({ pathname: '/food/add', params: lastCode ? { barcode: lastCode } : {} });
  }

  const cameraUsable = Platform.OS !== 'web' && permission?.granted;

  /* ---------------------------- Permission ---------------------------- */

  if (Platform.OS === 'web' || permission?.status === 'denied') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
        <Header onClose={() => router.back()} title="Scan a barcode" />
        <PermissionGate
          state={Platform.OS === 'web' ? 'unavailable' : 'denied'}
          reason="Annapurna needs the camera to read barcodes on packets."
          onRequest={requestPermission}
          onCancel={enterManually}
        />
        {ENV.DEMO_MODE && <SampleCodes onPick={lookup} />}
        <ResultSheet
          phase={phase}
          product={product}
          lastCode={lastCode}
          onUse={useThisProduct}
          onManual={enterManually}
          onRetry={() => setPhase('scanning')}
        />
      </View>
    );
  }

  if (!permission) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
        <Header onClose={() => router.back()} title="Scan a barcode" />
        <PermissionGate
          state="undetermined"
          reason="Annapurna needs the camera to read barcodes on packets. Nothing is recorded — the camera is only used while this screen is open."
          onRequest={requestPermission}
          onCancel={enterManually}
        />
      </View>
    );
  }

  /* ------------------------------ Camera ------------------------------ */

  return (
    <View style={{ flex: 1, backgroundColor: colors.cameraBackdrop }}>
      {cameraUsable && (
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{
            barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39'],
          }}
          onBarcodeScanned={phase === 'scanning' ? onBarcodeScanned : undefined}
        />
      )}

      {/* Overlay */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          paddingTop: insets.top,
        }}
      >
        <Header onClose={() => router.back()} title="Scan a barcode" light />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          {phase === 'looking-up' ? (
            <View style={{ alignItems: 'center', gap: spacing.lg }}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[typography.body, { color: colors.textOnCamera }]}>Looking up that product…</Text>
            </View>
          ) : (
            <ScanFrame hint="Hold the barcode inside the frame" />
          )}
        </View>

        <View style={{ padding: spacing['2xl'], paddingBottom: Math.max(insets.bottom, spacing.xl) }}>
          <Pressable
            onPress={enterManually}
            accessibilityRole="button"
            accessibilityLabel="Enter manually instead"
            style={{ alignSelf: 'center', padding: spacing.md }}
          >
            <Text style={[typography.bodyStrong, { color: colors.textOnCamera }]}>Enter manually instead</Text>
          </Pressable>
        </View>
      </View>

      <ResultSheet
        phase={phase}
        product={product}
        lastCode={lastCode}
        onUse={useThisProduct}
        onManual={enterManually}
        onRetry={() => setPhase('scanning')}
      />
    </View>
  );
}

/* ------------------------------ Pieces ------------------------------ */

function Header({ onClose, title, light = false }: { onClose: () => void; title: string; light?: boolean }) {
  const { colors, spacing, typography } = useTheme();
  const tint = light ? colors.textOnCamera : colors.text;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
      }}
    >
      <Pressable
        onPress={onClose}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="Close scanner"
        style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name="close" size={24} color={tint} />
      </Pressable>
      <Text style={[typography.h3, { color: tint }]}>{title}</Text>
    </View>
  );
}

/**
 * Real barcodes to tap where there is no camera — a browser, or a phone that
 * refused the permission. These run the same live lookup the camera does, so
 * what you see here is what a real tin does.
 */
function SampleCodes({ onPick }: { onPick: (code: string) => void }) {
  const { colors, spacing, typography, radius } = useTheme();
  return (
    <View style={{ padding: spacing['2xl'], gap: spacing.md }}>
      <Text style={[typography.tiny, { color: colors.textSecondary, letterSpacing: 0.4 }]}>
        NO CAMERA? TAP A REAL BARCODE TO LOOK IT UP
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ height: 36 }}>
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {SAMPLE_BARCODES.map((b) => (
            <Pressable
              key={b.barcode}
              onPress={() => onPick(b.barcode)}
              accessibilityRole="button"
              accessibilityLabel={`Look up ${b.label}`}
              style={({ pressed }) => ({
                height: 36,
                justifyContent: 'center',
                paddingHorizontal: 14,
                borderRadius: radius.pill,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.card,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <Text style={[typography.caption, { color: colors.text, fontWeight: '600' }]}>{b.label}</Text>
            </Pressable>
          ))}
          <Pressable
            onPress={() => onPick(UNKNOWN_BARCODE)}
            accessibilityRole="button"
            accessibilityLabel="Look up a barcode that is in no database"
            style={({ pressed }) => ({
              height: 36,
              justifyContent: 'center',
              paddingHorizontal: 14,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderStyle: 'dashed',
              borderColor: colors.border,
              opacity: pressed ? 0.75 : 1,
            })}
          >
            <Text style={[typography.caption, { color: colors.textSecondary, fontWeight: '600' }]}>
              Unknown code
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

function ResultSheet({
  phase,
  product,
  lastCode,
  onUse,
  onManual,
  onRetry,
}: {
  phase: Phase;
  product: ScannedProduct | null;
  lastCode: string;
  onUse: () => void;
  onManual: () => void;
  onRetry: () => void;
}) {
  const { colors, spacing, typography, radius } = useTheme();

  if (phase === 'found' && product) {
    const cat = CATEGORIES[product.category];
    return (
      <Modal open onClose={onRetry} maxWidth={420}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing.lg }}>
          <Ionicons name="checkmark-circle" size={20} color={colors.success} />
          <Text style={[typography.bodyStrong, { color: colors.success }]}>Product found</Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
          <View
            style={{
              width: 58,
              height: 58,
              borderRadius: radius.md,
              backgroundColor: cat.tint,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={cat.icon} size={26} color={cat.color} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={[typography.h3, { color: colors.text }]}>{product.name}</Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              {product.brand ? `${product.brand} · ` : ''}
              {product.quantity} {product.unit} · {cat.label}
            </Text>
          </View>
        </View>

        <View
          style={{
            flexDirection: 'row',
            gap: 9,
            backgroundColor: colors.cardMuted,
            borderRadius: radius.md,
            padding: spacing.md,
            marginTop: spacing.lg,
          }}
        >
          <Ionicons name="information-circle-outline" size={16} color={colors.textSecondary} />
          <Text style={[typography.caption, { color: colors.textSecondary, flex: 1, lineHeight: 18 }]}>
            We'll suggest an expiry about {product.suggestedShelfLifeDays} days out. Check the packet and
            change it on the next screen.
          </Text>
        </View>

        <View style={{ gap: spacing.md, marginTop: spacing.xl }}>
          <Button label="Add to inventory" onPress={onUse} size="lg" fullWidth icon="checkmark" />
          <Button label="Scan something else" onPress={onRetry} variant="secondary" size="lg" fullWidth />
        </View>
      </Modal>
    );
  }

  if (phase === 'not-found') {
    return (
      <Modal open onClose={onRetry} maxWidth={420}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing.md }}>
          <Ionicons name="help-circle" size={20} color={colors.warning} />
          <Text style={[typography.bodyStrong, { color: colors.warning }]}>Product not found</Text>
        </View>

        <Text style={[typography.body, { color: colors.textSecondary, lineHeight: 21 }]}>
          We could not find a product for barcode {lastCode}. You can type the details in yourself — it
          takes about twenty seconds.
        </Text>

        <View style={{ gap: spacing.md, marginTop: spacing.xl }}>
          <Button label="Enter manually" onPress={onManual} size="lg" fullWidth icon="create-outline" />
          <Button label="Scan again" onPress={onRetry} variant="secondary" size="lg" fullWidth />
        </View>
      </Modal>
    );
  }

  return null;
}
