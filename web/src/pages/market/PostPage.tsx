import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { useErrorText } from '../../auth/useSubmit';
import { Field, FormAlert } from '../../components/Field';
import { usePosition } from '../../components/market';
import { buttonClass } from '../../components/ui';
import { rupees, saleSplit } from '../../lib/fees';
import { shrinkImage } from '../../lib/images';
import { MAX_PHOTOS, validateListing, type ListingErrors, type ListingField } from '../../lib/listingRules';
import { marketApi, MARKET_ENABLED, type Allergen, type FoodType, type ListingKind, type Temperature } from '../../services/api/market';
import { AuthError } from '../../services/api/types';

const ALLERGENS: Allergen[] = ['nuts', 'dairy', 'gluten', 'soy', 'seafood'];
const CHECKS = ['hygiene', 'temperature', 'covered', 'honest'] as const;

/** "2026-11-24T18:30" for <input type="datetime-local"> in the phone's own time zone. */
function localInput(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
const toIso = (local: string) => (local ? new Date(local).toISOString() : '');

export function PostPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { status, user } = useAuth();
  const { center, state: where } = usePosition();
  const errorText = useErrorText();
  const now = Date.now();
  const [kind, setKind] = useState<ListingKind>('donation');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [quantity, setQuantity] = useState('');
  const [foodType, setFoodType] = useState<FoodType>('veg');
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [temperature, setTemperature] = useState<Temperature>('hot');
  const [packed, setPacked] = useState(true);
  const [cookedAt, setCookedAt] = useState(localInput(now - 30 * 60_000));
  const [availableUntil, setAvailableUntil] = useState(localInput(now + 4 * 3_600_000));
  const [pickupUntil, setPickupUntil] = useState(localInput(now + 3 * 3_600_000));
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [checks, setChecks] = useState<Record<(typeof CHECKS)[number], boolean>>({ hygiene: false, temperature: false, covered: false, honest: false });
  const [errors, setErrors] = useState<ListingErrors>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthError | null>(null);

  if (!MARKET_ENABLED) return <Navigate to="/account" replace />;
  if (status === 'signedOut') return <Navigate to="/login" replace />;
  if (status !== 'signedIn' || !user) return <p className="p-4">{t('discover.loading')}</p>;
  if (user.accountType !== 'business') return <Navigate to="/discover" replace />;

  const verified = user.verificationStatus === 'verified';
  const canSell = verified && /^\d{14}$/.test(user.fssaiNumber ?? '');
  const total = Number(price) || 0;
  const split = saleSplit(total);

  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    const next = [...photos];
    for (const file of Array.from(files)) {
      if (next.length >= MAX_PHOTOS) break;
      if (!file.type.startsWith('image/')) continue;
      try {
        // Small enough to keep and send; a 4 MB camera photo becomes ~100 KB.
        next.push(await shrinkImage(file));
      } catch {
        // An image the browser cannot read is skipped.
      }
    }
    setPhotos(next);
    setErrors((e) => ({ ...e, photos: undefined }));
  };

  const fieldError = (f: ListingField) => (errors[f] ? t(`post.errors.${errors[f]}`) : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validateListing({
      kind,
      title,
      photoCount: photos.length,
      quantity: Number(quantity),
      cookedAt: toIso(cookedAt),
      availableUntil: toIso(availableUntil),
      pickupUntil: toIso(pickupUntil),
      price: Number(price) || 0,
      originalPrice: Number(originalPrice) || 0,
      area,
      address,
      checklistDone: CHECKS.every((c) => checks[c]),
    });
    setErrors(found);
    const first = (Object.keys(found) as ListingField[])[0];
    if (first) {
      document.getElementById(`post-${first}`)?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await marketApi.create({
        kind,
        title: title.trim(),
        description: description.trim() || undefined,
        foodType,
        allergens,
        temperature,
        packed,
        quantity: Number(quantity),
        price: kind === 'sale' ? Number(price) : 0,
        originalPrice: kind === 'sale' ? Number(originalPrice) : undefined,
        cookedAt: toIso(cookedAt),
        availableUntil: toIso(availableUntil),
        pickupUntil: toIso(pickupUntil),
        area: area.trim(),
        address: address.trim(),
        location: center,
        photos,
      });
      navigate('/dashboard?posted=1');
    } catch (err) {
      setError(err instanceof AuthError ? err : new AuthError('server'));
    } finally {
      setBusy(false);
    }
  };

  const radioCard = 'flex min-h-touch cursor-pointer items-center gap-3 rounded-card border-2 border-border bg-card p-3 has-[:checked]:border-primary';
  const known: Record<string, string> = { not_verified: t('post.verifyFirst'), no_fssai: t('post.needFssai') };

  return (
    <div className="mx-auto w-full max-w-md px-4 pt-5 pb-28">
      <h1 className="text-h1 font-extrabold">{t('post.title')}</h1>
      {!verified && (
        <div className="mt-4">
          <FormAlert tone="info">
            {t('post.verifyFirst')}{' '}
            <Link to="/get-verified" className="underline">
              {t('auth.account.getVerified')}
            </Link>
          </FormAlert>
        </div>
      )}
      <form noValidate onSubmit={(e) => void submit(e)} className="mt-5 grid gap-5">
        <fieldset className="grid grid-cols-2 gap-3">
          <legend className="mb-2 font-semibold">{t('post.kindLabel')}</legend>
          {(['donation', 'sale'] as const).map((k) => (
            <label key={k} className={radioCard}>
              <input type="radio" name="kind" value={k} checked={kind === k} disabled={k === 'sale' && !canSell} onChange={() => setKind(k)} className="size-5 accent-primary" />
              <span className="font-bold">{t(`market.kind.${k}`)}</span>
            </label>
          ))}
        </fieldset>
        {!canSell && verified && <p className="-mt-3 text-caption text-text-2">{t('post.needFssai')}</p>}

        <Field id="post-title" label={t('post.titleLabel')} value={title} onChange={(e) => setTitle(e.target.value)} error={fieldError('title')} maxLength={80} />
        <div className="grid gap-1">
          <label htmlFor="post-description" className="font-semibold">
            {t('post.descriptionLabel')}
          </label>
          <textarea
            id="post-description"
            rows={2}
            maxLength={300}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-control border-2 border-border-strong bg-card p-3 text-text focus-visible:border-primary"
          />
        </div>

        <div className="grid gap-2">
          <span id="post-photos-label" className="font-semibold">
            {t('post.photosLabel', { max: MAX_PHOTOS })}
          </span>
          <div className="grid grid-cols-4 gap-2">
            {photos.map((src, i) => (
              <button
                key={src}
                type="button"
                onClick={() => setPhotos(photos.filter((p) => p !== src))}
                aria-label={t('post.removePhoto', { n: i + 1 })}
                className="relative overflow-hidden rounded-control border border-border"
              >
                <img src={src} alt="" className="aspect-square w-full object-cover" />
                <span aria-hidden="true" className="absolute top-1 right-1 rounded-full bg-card px-1.5 text-caption font-bold">
                  ✕
                </span>
              </button>
            ))}
          </div>
          {photos.length < MAX_PHOTOS && (
            <>
              <input id="post-photos" type="file" accept="image/*" capture="environment" multiple aria-labelledby="post-photos-label" onChange={(e) => void addPhotos(e.target.files)} className="peer sr-only" />
              <label htmlFor="post-photos" className={`${buttonClass.secondary} cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-primary`}>
                {t('post.addPhoto')}
              </label>
            </>
          )}
          {errors.photos && <p className="text-caption font-semibold text-danger">{fieldError('photos')}</p>}
        </div>

        <Field id="post-quantity" label={t('post.quantityLabel')} inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value.replace(/\D/g, ''))} error={fieldError('quantity')} />

        <fieldset className="grid grid-cols-3 gap-2">
          <legend className="mb-2 font-semibold">{t('post.foodTypeLabel')}</legend>
          {(['veg', 'egg', 'nonveg'] as const).map((f) => (
            <label key={f} className={radioCard}>
              <input type="radio" name="foodType" checked={foodType === f} onChange={() => setFoodType(f)} className="size-5 accent-primary" />
              <span className="text-caption font-bold">{t(`market.food.${f}`)}</span>
            </label>
          ))}
        </fieldset>

        <fieldset className="grid gap-2">
          <legend className="mb-2 font-semibold">{t('post.allergensLabel')}</legend>
          <div className="flex flex-wrap gap-2">
            {ALLERGENS.map((a) => (
              <label key={a} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 border-border bg-card px-3 has-[:checked]:border-primary">
                <input
                  type="checkbox"
                  checked={allergens.includes(a)}
                  onChange={(e) => setAllergens(e.target.checked ? [...allergens, a] : allergens.filter((x) => x !== a))}
                  className="size-4 accent-primary"
                />
                <span className="text-caption font-semibold">{t(`post.allergen.${a}`)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="grid grid-cols-3 gap-2">
          <legend className="mb-2 font-semibold">{t('post.temperatureLabel')}</legend>
          {(['hot', 'chilled', 'room'] as const).map((x) => (
            <label key={x} className={radioCard}>
              <input type="radio" name="temperature" checked={temperature === x} onChange={() => setTemperature(x)} className="size-5 accent-primary" />
              <span className="text-caption font-bold">{t(`post.temperature.${x}`)}</span>
            </label>
          ))}
        </fieldset>

        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="mb-2 font-semibold">{t('post.packingLabel')}</legend>
          <label className={radioCard}>
            <input type="radio" name="packed" checked={packed} onChange={() => setPacked(true)} className="size-5 accent-primary" />
            <span className="text-caption font-bold">{t('listing.packed')}</span>
          </label>
          <label className={radioCard}>
            <input type="radio" name="packed" checked={!packed} onChange={() => setPacked(false)} className="size-5 accent-primary" />
            <span className="text-caption font-bold">{t('listing.bringContainers')}</span>
          </label>
        </fieldset>

        <Field id="post-cookedAt" type="datetime-local" label={t('post.cookedAtLabel')} value={cookedAt} onChange={(e) => setCookedAt(e.target.value)} />
        <Field id="post-availableUntil" type="datetime-local" label={t('post.safeUntilLabel')} hint={t('post.safeUntilHint')} value={availableUntil} onChange={(e) => setAvailableUntil(e.target.value)} error={fieldError('availableUntil')} />
        <Field id="post-pickupUntil" type="datetime-local" label={t('post.pickupUntilLabel')} value={pickupUntil} onChange={(e) => setPickupUntil(e.target.value)} error={fieldError('pickupUntil')} />

        {kind === 'sale' && (
          <div className="grid gap-3 rounded-card border border-border bg-card p-4">
            <Field id="post-originalPrice" label={t('post.originalPriceLabel')} inputMode="numeric" value={originalPrice} onChange={(e) => setOriginalPrice(e.target.value.replace(/\D/g, ''))} error={fieldError('originalPrice')} />
            <Field id="post-price" label={t('post.priceLabel')} hint={t('post.priceHint')} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} error={fieldError('price')} />
            {total > 0 && <p className="text-caption">{t('post.feePreview', { fee: rupees(split.fee), payout: rupees(split.payout) })}</p>}
            <Link to="/pricing" className="text-caption font-semibold text-primary-ink underline">
              {t('pricing.link')}
            </Link>
          </div>
        )}

        <Field id="post-area" label={t('post.areaLabel')} hint={t('post.areaHint')} value={area} onChange={(e) => setArea(e.target.value)} error={fieldError('area')} maxLength={80} />
        <Field id="post-address" label={t('post.addressLabel')} hint={t('post.addressHint')} value={address} onChange={(e) => setAddress(e.target.value)} error={fieldError('address')} maxLength={200} />
        <p className="-mt-3 text-caption text-text-2">{where === 'here' ? t('post.locationHere') : t('post.locationFallback')}</p>

        <fieldset className="grid gap-2 rounded-card border border-border bg-card p-4">
          <legend className="px-1 font-semibold">{t('post.checklistLabel')}</legend>
          {CHECKS.map((c) => (
            <label key={c} className="flex min-h-11 cursor-pointer items-start gap-3">
              <input type="checkbox" id={c === 'hygiene' ? 'post-checklist' : undefined} checked={checks[c]} onChange={(e) => setChecks({ ...checks, [c]: e.target.checked })} className="mt-1 size-5 shrink-0 accent-primary" />
              <span>{t(`post.check.${c}`)}</span>
            </label>
          ))}
          {errors.checklist && <p className="text-caption font-semibold text-danger">{fieldError('checklist')}</p>}
        </fieldset>

        {error && <FormAlert>{(error.serverCode && known[error.serverCode]) || errorText(error)}</FormAlert>}
        <button type="submit" disabled={busy || !verified} className={buttonClass.primary}>
          {busy ? t('auth.busy') : t('post.submit')}
        </button>
      </form>
    </div>
  );
}
