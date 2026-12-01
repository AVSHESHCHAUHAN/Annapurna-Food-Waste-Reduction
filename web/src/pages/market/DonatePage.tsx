import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { Field, FormAlert } from '../../components/Field';
import { Page } from '../../components/Page';
import { PickupPoint, rememberPickup, savedPickup, type Pickup } from '../../components/PickupPoint';
import { buttonClass } from '../../components/ui';
import { HOME_LIVE_LIMIT, validateHomeDonation, type HomeError, type HomeField } from '../../lib/homeDonation';
import { shrinkImage } from '../../lib/images';
import { MAX_PHOTOS } from '../../lib/listingRules';
import { marketApi, MARKET_ENABLED, type FoodType } from '../../services/api/market';
import { AuthError } from '../../services/api/types';

const CHECKS = ['sealed', 'date', 'notCooked', 'honest'] as const;
const ORDER: HomeField[] = ['title', 'photos', 'quantity', 'weightKg', 'bestBefore', 'pickupUntil', 'area', 'address', 'location', 'checklist'];

/** "2026-12-01T18:00" for a datetime-local input, in this phone's time. */
function localInput(ms: number): string {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}

/**
 * Give unopened packaged food or dry groceries to NGOs nearby. Free, never
 * home-cooked. Simpler than a business's form on purpose.
 */
export function DonatePage() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const navigate = useNavigate();
  const now = Date.now();
  const [itemKind, setItemKind] = useState<'packaged' | 'grocery'>('packaged');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [quantity, setQuantity] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [foodType, setFoodType] = useState<FoodType>('veg');
  const [bestBefore, setBestBefore] = useState('');
  const [pickupUntil, setPickupUntil] = useState(localInput(now + 24 * 3_600_000));
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [pickup, setPickup] = useState<Pickup | null>(savedPickup);
  const [checks, setChecks] = useState<Record<(typeof CHECKS)[number], boolean>>({ sealed: false, date: false, notCooked: false, honest: false });
  const [errors, setErrors] = useState<Partial<Record<HomeField, HomeError>>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (!MARKET_ENABLED) return <Navigate to="/account" replace />;
  if (status === 'signedOut') return <Navigate to="/login" replace />;
  if (status !== 'signedIn' || !user) return <p className="p-4">{t('discover.loading')}</p>;
  if (user.accountType === 'business') return <Navigate to="/post" replace />;
  if (user.accountType !== 'buyer') return <Navigate to="/dashboard" replace />;

  const fieldError = (f: HomeField) => (errors[f] ? t(`donate.errors.${errors[f]}`) : undefined);
  /** A fixed field loses its error at once, not on the next submit. */
  const fix = (f: HomeField) =>
    setErrors((e) => {
      if (!e[f]) return e;
      const next = { ...e };
      delete next[f];
      return next;
    });

  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    const next = [...photos];
    for (const file of Array.from(files)) {
      if (next.length >= MAX_PHOTOS) break;
      if (!file.type.startsWith('image/')) continue;
      try {
        next.push(await shrinkImage(file));
      } catch {
        // An image the browser cannot read is skipped.
      }
    }
    setPhotos(next);
    if (next.length) fix('photos');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setProblem(null);
    const pickupIso = pickupUntil ? new Date(pickupUntil).toISOString() : '';
    const found = validateHomeDonation({
      title,
      photoCount: photos.length,
      quantity: Number(quantity),
      weightKg: Number(weightKg),
      bestBefore,
      pickupUntil: pickupIso,
      area,
      address,
      location: pickup?.point ?? null,
      checklistDone: CHECKS.every((c) => checks[c]),
    });
    setErrors(found);
    const first = ORDER.find((f) => found[f]);
    if (first) {
      document.getElementById(`donate-${first}`)?.focus();
      return;
    }
    setBusy(true);
    try {
      await marketApi.donateFromHome({
        itemKind,
        title: title.trim(),
        description: description.trim() || undefined,
        foodType,
        quantity: Number(quantity),
        weightKg: Number(weightKg),
        bestBefore,
        pickupUntil: pickupIso,
        sealed: true,
        area: area.trim(),
        address: address.trim(),
        location: (pickup as Pickup).point,
        photos,
      });
      rememberPickup((pickup as Pickup).point);
      navigate('/dashboard?donated=1');
    } catch (err) {
      const code = err instanceof AuthError ? err.serverCode : undefined;
      setProblem(
        code === 'too_many_live'
          ? t('donate.tooMany', { count: HOME_LIVE_LIMIT })
          : code === 'past_best_before'
            ? t('donate.errors.bestBeforePast')
            : err instanceof AuthError && err.code === 'network'
              ? t('auth.errors.network')
              : t('donate.failed'),
      );
    } finally {
      setBusy(false);
    }
  };

  const segment =
    'flex min-h-touch cursor-pointer items-center justify-center gap-2 rounded-card border-2 border-border bg-card px-3 py-3 text-center has-[:checked]:border-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary';

  return (
    <Page width="narrow" title={t('donate.title')} subtitle={t('donate.subtitle')}>
      <div className="mb-5 rounded-card bg-primary-soft p-4 text-primary-ink">
        <p className="font-bold">{t('donate.rulesTitle')}</p>
        <ul className="mt-2 grid list-disc gap-1 pl-5 text-caption font-semibold">
          <li>{t('donate.rules.what')}</li>
          <li>{t('donate.rules.never')}</li>
          <li>{t('donate.rules.who')}</li>
        </ul>
      </div>
      <form noValidate onSubmit={(e) => void submit(e)} className="grid gap-5">
        <Section id="donate-what-title" title={t('donate.sections.what')}>
          <fieldset>
            <legend className="mb-2 font-semibold">{t('donate.kindLabel')}</legend>
            <div className="grid grid-cols-2 gap-2">
              {(['packaged', 'grocery'] as const).map((k) => (
                <label key={k} className={segment}>
                  <input type="radio" name="itemKind" checked={itemKind === k} onChange={() => setItemKind(k)} className="size-5 accent-primary" />
                  <span className="text-caption leading-tight font-bold">{t(`donate.kinds.${k}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <Field
            id="donate-title"
            label={t('donate.titleLabel')}
            hint={t(`donate.titleHint.${itemKind}`)}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              fix('title');
            }}
            error={fieldError('title')}
            maxLength={80}
          />
          <div className="grid gap-1">
            <label htmlFor="donate-description" className="font-semibold">
              {t('donate.descriptionLabel')}
            </label>
            <textarea
              id="donate-description"
              rows={2}
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-control border border-border-strong bg-card p-3 text-text focus-visible:border-primary"
            />
          </div>
          <div className="grid gap-2">
            <span id="donate-photos-label" className="font-semibold">
              {t('donate.photosLabel')}
            </span>
            <p className="-mt-1 text-caption text-text-2">{t('donate.photosHint')}</p>
            {photos.length > 0 && (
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
            )}
            {photos.length < MAX_PHOTOS && (
              <>
                <input
                  id="donate-photos"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  aria-labelledby="donate-photos-label"
                  onChange={(e) => void addPhotos(e.target.files)}
                  className="peer sr-only"
                />
                <label htmlFor="donate-photos" className={`${buttonClass.secondary} cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-primary`}>
                  {t('post.addPhoto')}
                </label>
              </>
            )}
            {errors.photos && <p className="text-caption font-semibold text-danger">{fieldError('photos')}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id="donate-quantity"
              label={t('donate.quantityLabel')}
              hint={t('donate.quantityHint')}
              inputMode="numeric"
              value={quantity}
              onChange={(e) => {
                setQuantity(e.target.value.replace(/\D/g, '').slice(0, 3));
                fix('quantity');
              }}
              error={fieldError('quantity')}
            />
            <Field
              id="donate-weightKg"
              label={t('donate.weightLabel')}
              hint={t('donate.weightHint')}
              inputMode="decimal"
              value={weightKg}
              onChange={(e) => {
                setWeightKg(e.target.value.replace(/[^\d.]/g, '').slice(0, 5));
                fix('weightKg');
              }}
              error={fieldError('weightKg')}
            />
          </div>
          <fieldset>
            <legend className="mb-2 font-semibold">{t('post.foodTypeLabel')}</legend>
            <div className="grid grid-cols-3 gap-2">
              {(['veg', 'egg', 'nonveg'] as const).map((f) => (
                <label key={f} className={segment}>
                  <input type="radio" name="foodType" checked={foodType === f} onChange={() => setFoodType(f)} className="size-5 accent-primary" />
                  <span className="text-caption leading-tight font-bold">{t(`market.food.${f}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </Section>

        <Section id="donate-when-title" title={t('donate.sections.when')}>
          <Field
            id="donate-bestBefore"
            type="date"
            label={t('donate.bestBeforeLabel')}
            hint={t('donate.bestBeforeHint')}
            value={bestBefore}
            onChange={(e) => {
              setBestBefore(e.target.value);
              fix('bestBefore');
              fix('pickupUntil');
            }}
            error={fieldError('bestBefore')}
          />
          <Field
            id="donate-pickupUntil"
            type="datetime-local"
            label={t('donate.pickupLabel')}
            hint={t('donate.pickupHint')}
            value={pickupUntil}
            onChange={(e) => {
              setPickupUntil(e.target.value);
              fix('pickupUntil');
            }}
            error={fieldError('pickupUntil')}
          />
        </Section>

        <Section id="donate-where-title" title={t('donate.sections.where')}>
          <Field
            id="donate-area"
            label={t('post.areaLabel')}
            hint={t('post.areaHint')}
            value={area}
            onChange={(e) => {
              setArea(e.target.value);
              fix('area');
            }}
            error={fieldError('area')}
            maxLength={80}
          />
          <Field
            id="donate-address"
            label={t('donate.addressLabel')}
            hint={t('post.addressHint')}
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              fix('address');
            }}
            error={fieldError('address')}
            maxLength={200}
          />
          <PickupPoint
            id="donate-location"
            value={pickup}
            onChange={(p) => {
              setPickup(p);
              fix('location');
            }}
            error={fieldError('location')}
          />
        </Section>

        <Section id="donate-checks-title" title={t('donate.checklistLabel')}>
          <div id="donate-checklist" tabIndex={-1} className="grid gap-2 rounded-control focus-visible:outline-2 focus-visible:outline-primary">
            {CHECKS.map((c) => (
              <label key={c} className="flex min-h-touch cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={checks[c]}
                  onChange={(e) => {
                    setChecks({ ...checks, [c]: e.target.checked });
                    fix('checklist');
                  }}
                  className="mt-1 size-5 shrink-0 accent-primary"
                />
                <span>{t(`donate.check.${c}`)}</span>
              </label>
            ))}
            {errors.checklist && <p className="text-caption font-semibold text-danger">{fieldError('checklist')}</p>}
          </div>
        </Section>

        {problem && <FormAlert>{problem}</FormAlert>}
        <button type="submit" disabled={busy} className={buttonClass.primary}>
          {busy ? t('auth.busy') : t('donate.submit')}
        </button>
        <Link to="/dashboard" className={`${buttonClass.secondary}`}>
          {t('donate.cancel')}
        </Link>
      </form>
    </Page>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-4 card p-4 sm:p-5">
      <h2 id={id} className="text-title font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}
