import { useState, type FormEvent, type ReactNode } from 'react';
import { FOOD_TAGS, type FoodTag, type Offer } from '../../lib/food';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../../auth/context';
import { useErrorText } from '../../auth/useSubmit';
import { Field, FormAlert } from '../../components/Field';
import { PickupPoint, rememberPickup, savedPickup, type Pickup } from '../../components/PickupPoint';
import { Page } from '../../components/Page';
import { roundTime, TimeChoice, type QuickTime } from '../../components/TimeChoice';
import { usePer } from '../../components/market';
import { HandIcon, StoreIcon } from '../../components/icons';
import { isSized, PORTION_UNITS, QUICK_SIZES, sizeLabel, type PortionUnit } from '../../lib/units';
import { buttonClass } from '../../components/ui';
import { MIN_SALE_DISCOUNT, rupees, saleSplit } from '../../lib/fees';
import { shrinkImage } from '../../lib/images';
import { MAX_PHOTOS, validateListing, type ListingErrors, type ListingField } from '../../lib/listingRules';
import { marketApi, MARKET_ENABLED, type Allergen, type FoodType, type ListingKind, type Temperature } from '../../services/api/market';
import { AuthError } from '../../services/api/types';
import { tapLinkClass } from '../auth/AuthCard';

const ALLERGENS: Allergen[] = ['nuts', 'dairy', 'gluten', 'soy', 'seafood'];
const CHECKS = ['hygiene', 'temperature', 'covered', 'honest'] as const;

const H = 3_600_000;
const toIso = (ms: number) => new Date(ms).toISOString();

export function PostPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { status, user } = useAuth();
  const errorText = useErrorText();
  const [params] = useSearchParams();
  const kindParam = params.get('kind');
  const kind: ListingKind | null = kindParam === 'donation' || kindParam === 'sale' ? kindParam : null;
  // One "now" for the whole form, so the quick times keep their values while it is filled in.
  const [now] = useState(() => Date.now());
  const per = usePer();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<PortionUnit>('plate');
  const [size, setSize] = useState('');
  const [foodType, setFoodType] = useState<FoodType>('veg');
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [tags, setTags] = useState<FoodTag[]>([]);
  const [offer, setOffer] = useState<'none' | Offer>('none');
  const [offerNote, setOfferNote] = useState('');
  const [temperature, setTemperature] = useState<Temperature>('hot');
  const [packed, setPacked] = useState(true);
  const [cookedAt, setCookedAt] = useState(() => roundTime(now - 0.5 * H, 'down'));
  const [availableUntil, setAvailableUntil] = useState(() => roundTime(now + 4 * H));
  const [pickupUntil, setPickupUntil] = useState(() => roundTime(now + 3 * H));
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [pickup, setPickup] = useState<Pickup | null>(savedPickup);
  const [checks, setChecks] = useState<Record<(typeof CHECKS)[number], boolean>>({ hygiene: false, temperature: false, covered: false, honest: false });
  // After the first attempt the form is checked as it changes, so a fixed field loses its message at once.
  const [tried, setTried] = useState(false);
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
  const sized = isSized(unit);
  const portion = { unit, ...(sized && Number(size) > 0 ? { portionSize: Number(size) } : {}) };
  const perLabel = sized && !(Number(size) > 0) ? t(`units.short.${unit}`) : per(portion);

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
  };

  const check = (): ListingErrors =>
    kind
      ? validateListing({
          kind,
          title,
          photoCount: photos.length,
          quantity: Number(quantity),
          unit,
          ...(sized ? { portionSize: Number(size) } : {}),
          cookedAt: toIso(cookedAt),
          availableUntil: toIso(availableUntil),
          pickupUntil: toIso(pickupUntil),
          price: Number(price) || 0,
          originalPrice: Number(originalPrice) || 0,
          area,
          address,
          location: pickup?.point ?? null,
          checklistDone: CHECKS.every((c) => checks[c]),
          ...(offer === 'none' ? {} : { offer, offerNote }),
        })
      : {};
  const errors: ListingErrors = tried ? check() : {};
  const fieldError = (f: ListingField) => (errors[f] ? t(`post.errors.${errors[f]}`) : undefined);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!kind) return;
    setTried(true);
    const found = check();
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
        tags,
        ...(kind === 'sale' && offer !== 'none' ? { offer, ...(offerNote.trim() ? { offerNote: offerNote.trim() } : {}) } : {}),
        temperature,
        packed,
        quantity: Number(quantity),
        unit,
        ...(sized ? { portionSize: Number(size) } : {}),
        price: kind === 'sale' ? Number(price) : 0,
        originalPrice: kind === 'sale' ? Number(originalPrice) : undefined,
        cookedAt: toIso(cookedAt),
        availableUntil: toIso(availableUntil),
        pickupUntil: toIso(pickupUntil),
        area: area.trim(),
        address: address.trim(),
        location: pickup!.point,
        photos,
      });
      rememberPickup(pickup!.point);
      navigate('/dashboard?posted=1');
    } catch (err) {
      setError(err instanceof AuthError ? err : new AuthError('server'));
    } finally {
      setBusy(false);
    }
  };

  const radioCard =
    'flex min-h-touch cursor-pointer items-center gap-3 rounded-card border-2 border-border bg-card p-3 has-[:checked]:border-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary';
  // Three short choices in a row: the dot above the words, so long words
  // ("Room temperature") get the whole width of the box instead of spilling.
  const segment =
    'flex min-h-touch cursor-pointer flex-col items-center justify-center gap-1.5 rounded-card border-2 border-border bg-card px-2 py-3 text-center has-[:checked]:border-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary';
  const section = 'grid gap-4 card p-4 sm:p-5';
  const known: Record<string, string> = { not_verified: t('post.verifyFirst'), no_fssai: t('post.needFssai') };

  // Not checked yet: say so plainly, instead of a long form that cannot be sent.
  if (!verified) {
    const pending = user.verificationStatus === 'pending';
    return (
      <Page width="narrow" title={t('post.title')}>
        <section className="grid gap-4 card p-5">
          <h2 className="text-h2 font-bold">{pending ? t('post.pendingTitle') : t('post.verifyTitle')}</h2>
          <p className="text-text-2">{pending ? t('post.pendingBody') : t('post.verifyBody')}</p>
          {pending ? (
            <Link to="/dashboard" className={buttonClass.secondary}>
              {t('nav.dashboard')}
            </Link>
          ) : (
            <Link to="/get-verified" className={buttonClass.primary}>
              {t('auth.account.getVerified')}
            </Link>
          )}
        </section>
      </Page>
    );
  }

  // First: give it away or sell it. Two different forms, not one switch inside a long form.
  if (!kind || (kind === 'sale' && !canSell)) {
    return (
      <Page width="narrow" title={t('post.title')} subtitle={t('post.chooseSubtitle')}>
        <div className="grid gap-4">
          <Choice to="/post?kind=donation" Icon={HandIcon} title={t('post.choose.donation')} body={t('post.choose.donationBody')} />
          {canSell ? (
            <Choice to="/post?kind=sale" Icon={StoreIcon} title={t('post.choose.sale')} body={t('post.choose.saleBody', { percent: Math.round(MIN_SALE_DISCOUNT * 100) })} />
          ) : (
            <div className="grid gap-2 card p-5 opacity-80">
              <p className="text-title font-bold">{t('post.choose.sale')}</p>
              <p className="font-semibold text-warn">{t('post.needFssai')}</p>
              <Link to="/get-verified" className={`${tapLinkClass} text-caption`}>
                {t('auth.account.getVerified')}
              </Link>
            </div>
          )}
        </div>
      </Page>
    );
  }

  const sale = kind === 'sale';
  const quickCooked: QuickTime[] = [
    { key: 'now', label: t('time.justNow'), at: roundTime(now, 'down') },
    { key: '30m', label: t('time.minutesAgo', { count: 30 }), at: roundTime(now - 0.5 * H, 'down') },
    { key: '1h', label: t('time.hoursAgo', { count: 1 }), at: roundTime(now - H, 'down') },
    { key: '2h', label: t('time.hoursAgo', { count: 2 }), at: roundTime(now - 2 * H, 'down') },
    { key: '4h', label: t('time.hoursAgo', { count: 4 }), at: roundTime(now - 4 * H, 'down') },
  ];
  const tonight = new Date(now);
  tonight.setHours(23, 0, 0, 0);
  const quickSafe: QuickTime[] = [
    ...[2, 4, 6, 8].map((h) => ({ key: `${h}h`, label: t('time.inHours', { count: h }), at: roundTime(now + h * H) })),
    ...(tonight.getTime() > now + H ? [{ key: 'tonight', label: t('time.tonight11'), at: tonight.getTime() }] : []),
  ];
  const quickPickup: QuickTime[] = [
    ...[1, 2, 3].map((h) => ({ key: `${h}h`, label: t('time.inHours', { count: h }), at: roundTime(now + h * H) })),
    { key: 'safe', label: t('time.untilSafe'), at: availableUntil },
  ];
  const howMany = unit === 'plate' || unit === 'piece' ? t(`post.howMany.${unit}`) : t('post.howMany.pack', { size: Number(size) > 0 ? sizeLabel(unit, Number(size)) : t(`units.short.${unit}`) });

  return (
    <Page width="narrow" title={sale ? t('post.titleSale') : t('post.titleDonation')} subtitle={sale ? t('post.subtitleSale') : t('post.subtitleDonation')}>
      <p className="-mt-2 mb-4 text-caption">
        <Link to={sale ? '/post?kind=donation' : canSell ? '/post?kind=sale' : '/post'} className={tapLinkClass}>
          {sale ? t('post.switchToDonation') : t('post.switchToSale')}
        </Link>
      </p>
      <form noValidate onSubmit={(e) => void submit(e)} className="grid gap-5">
        <Section id="post-what" title={t('post.sections.what')}>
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
              className="w-full rounded-control border border-border-strong bg-card p-3 text-text focus-visible:border-primary"
            />
          </div>
          <div className="grid gap-2">
            <span id="post-photos-label" className="font-semibold">
              {t('post.photosLabel', { max: MAX_PHOTOS })}
            </span>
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
                <input id="post-photos" type="file" accept="image/*" capture="environment" multiple aria-labelledby="post-photos-label" onChange={(e) => void addPhotos(e.target.files)} className="peer sr-only" />
                <label htmlFor="post-photos" className={`${buttonClass.secondary} cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-primary`}>
                  {t('post.addPhoto')}
                </label>
              </>
            )}
            {errors.photos && <p className="text-caption font-semibold text-danger">{fieldError('photos')}</p>}
          </div>
        </Section>

        <Section id="post-amount" title={t('post.sections.amount')}>
          <fieldset>
            <legend className="mb-2 font-semibold">{t('post.unitLabel')}</legend>
            <div className="grid grid-cols-3 gap-2">
              {PORTION_UNITS.map((u) => (
                <label key={u} className={segment}>
                  <input
                    type="radio"
                    name="unit"
                    checked={unit === u}
                    onChange={() => {
                      setUnit(u);
                      setSize('');
                    }}
                    className="size-5 accent-primary"
                  />
                  <span className="text-caption leading-tight font-bold">{t(`units.name.${u}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {isSized(unit) && (
            <div className="grid gap-2">
              <Field
                id="post-portionSize"
                label={t('post.sizeLabel', { unit: t(`units.short.${unit}`) })}
                hint={t('post.sizeHint')}
                inputMode={unit === 'g' || unit === 'ml' ? 'numeric' : 'decimal'}
                value={size}
                onChange={(e) => setSize(e.target.value.replace(unit === 'g' || unit === 'ml' ? /\D/g : /[^\d.]/g, '').slice(0, 6))}
                error={fieldError('portionSize')}
              />
              <div className="flex flex-wrap gap-2">
                {QUICK_SIZES[unit].map((q) => (
                  <button
                    key={q}
                    type="button"
                    aria-pressed={Number(size) === q}
                    onClick={() => setSize(String(q))}
                    className="min-h-touch rounded-full border-2 border-border bg-card px-4 text-caption font-bold aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary-ink"
                  >
                    {sizeLabel(unit, q)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Field id="post-quantity" label={howMany} inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value.replace(/\D/g, '').slice(0, 4))} error={fieldError('quantity')} />
        </Section>

        {sale && (
          <Section id="post-price-title" title={t('post.sections.price')}>
            <fieldset>
              <legend className="mb-2 font-semibold">{t('post.offerLabel')}</legend>
              <div className="grid grid-cols-3 gap-2">
                {(['none', 'bogo', 'combo'] as const).map((o) => (
                  <label key={o} className={segment}>
                    <input type="radio" name="offer" checked={offer === o} onChange={() => setOffer(o)} className="size-5 accent-primary" />
                    <span className="text-caption leading-tight font-bold">{o === 'none' ? t('post.offerNone') : t(`food.offers.${o}`)}</span>
                  </label>
                ))}
              </div>
              {offer !== 'none' && <p className="mt-2 text-caption text-text-2">{t(`post.offerHint.${offer}`)}</p>}
            </fieldset>
            {offer === 'combo' && (
              <Field id="post-offerNote" label={t('post.offerNoteLabel')} hint={t('post.offerNoteHint')} value={offerNote} onChange={(e) => setOfferNote(e.target.value)} error={fieldError('offerNote')} maxLength={60} />
            )}
            <Field
              id="post-originalPrice"
              label={t('post.originalPer', { per: perLabel })}
              inputMode="numeric"
              value={originalPrice}
              onChange={(e) => setOriginalPrice(e.target.value.replace(/\D/g, ''))}
              error={fieldError('originalPrice')}
            />
            <Field
              id="post-price"
              label={t('post.pricePer', { per: perLabel })}
              hint={t('post.priceHint')}
              inputMode="numeric"
              value={price}
              onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))}
              error={fieldError('price')}
            />
            {total > 0 && Number(originalPrice) > total && (
              <p className="text-caption font-bold text-sale">{t('market.off', { percent: Math.round((1 - total / Number(originalPrice)) * 100) })}</p>
            )}
            {total > 0 && (
              <p className="rounded-control bg-primary-soft p-3 text-caption font-semibold text-primary-ink">
                {t('post.feePreviewPer', { fee: rupees(split.fee), payout: rupees(split.payout), per: perLabel })}
                {Number(quantity) > 0 && <> {t('post.allValue', { total: rupees(total * Number(quantity)) })}</>}
              </p>
            )}
            <Link to="/pricing" className={`${tapLinkClass} text-caption`}>
              {t('pricing.link')}
            </Link>
          </Section>
        )}

        <Section id="post-food" title={t('post.sections.food')}>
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

          <fieldset>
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

          <fieldset>
            <legend className="font-semibold">{t('food.made')}</legend>
            <p className="mb-2 text-caption text-text-2">{t('post.tagsHint')}</p>
            <div className="flex flex-wrap gap-2">
              {FOOD_TAGS.map((tag) => (
                <label key={tag} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 border-border bg-card px-3 has-[:checked]:border-primary">
                  <input
                    type="checkbox"
                    checked={tags.includes(tag)}
                    onChange={(e) => {
                      // "No oil" and "Low oil" can't both be true: choosing one clears the other.
                      const other = tag === 'no_oil' ? 'low_oil' : tag === 'low_oil' ? 'no_oil' : null;
                      setTags(e.target.checked ? [...tags.filter((x) => x !== other), tag] : tags.filter((x) => x !== tag));
                    }}
                    className="size-4 accent-primary"
                  />
                  <span className="text-caption font-semibold">{t(`food.tags.${tag}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 font-semibold">{t('post.temperatureLabel')}</legend>
            <div className="grid grid-cols-3 gap-2">
              {(['hot', 'chilled', 'room'] as const).map((x) => (
                <label key={x} className={segment}>
                  <input type="radio" name="temperature" checked={temperature === x} onChange={() => setTemperature(x)} className="size-5 accent-primary" />
                  <span className="text-caption leading-tight font-bold">{t(`post.temperature.${x}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 font-semibold">{t('post.packingLabel')}</legend>
            <div className="grid grid-cols-2 gap-2">
              <label className={radioCard}>
                <input type="radio" name="packed" checked={packed} onChange={() => setPacked(true)} className="size-5 shrink-0 accent-primary" />
                <span className="min-w-0 text-caption leading-tight font-bold">{t('listing.packed')}</span>
              </label>
              <label className={radioCard}>
                <input type="radio" name="packed" checked={!packed} onChange={() => setPacked(false)} className="size-5 shrink-0 accent-primary" />
                <span className="min-w-0 text-caption leading-tight font-bold">{t('listing.bringContainers')}</span>
              </label>
            </div>
          </fieldset>
        </Section>

        <Section id="post-time" title={t('post.sections.time')}>
          <TimeChoice id="post-cookedAt" label={t('post.cookedAtLabel')} value={cookedAt} onChange={setCookedAt} quick={quickCooked} days={[-1, 0]} now={now} error={fieldError('cookedAt')} />
          <TimeChoice
            id="post-availableUntil"
            label={t('post.safeUntilLabel')}
            hint={t('post.safeUntilHint')}
            value={availableUntil}
            onChange={(ms) => {
              setAvailableUntil(ms);
              // Pickup can never end after the food stops being safe.
              if (pickupUntil > ms) setPickupUntil(ms);
            }}
            quick={quickSafe}
            days={[0, 1]}
            now={now}
            error={fieldError('availableUntil')}
          />
          <TimeChoice id="post-pickupUntil" label={t('post.pickupUntilLabel')} value={pickupUntil} onChange={setPickupUntil} quick={quickPickup} days={[0, 1]} now={now} error={fieldError('pickupUntil')} />
        </Section>

        <Section id="post-place" title={t('post.sections.pickup')}>
          <Field id="post-area" label={t('post.areaLabel')} hint={t('post.areaHint')} value={area} onChange={(e) => setArea(e.target.value)} error={fieldError('area')} maxLength={80} />
          <Field id="post-address" label={t('post.addressLabel')} hint={t('post.addressHint')} value={address} onChange={(e) => setAddress(e.target.value)} error={fieldError('address')} maxLength={200} />
          <PickupPoint value={pickup} onChange={setPickup} error={fieldError('location')} />
        </Section>

        {/* The legend is floated so it sits inside the card like the other section titles. */}
        <fieldset className={section}>
          <legend className="float-left w-full text-title font-bold">{t('post.checklistLabel')}</legend>
          <div className="grid gap-2">
            {CHECKS.map((c) => (
              <label key={c} className="flex min-h-11 cursor-pointer items-start gap-3">
                <input type="checkbox" id={c === 'hygiene' ? 'post-checklist' : undefined} checked={checks[c]} onChange={(e) => setChecks({ ...checks, [c]: e.target.checked })} className="mt-1 size-5 shrink-0 accent-primary" />
                <span>{t(`post.check.${c}`)}</span>
              </label>
            ))}
            {errors.checklist && <p className="text-caption font-semibold text-danger">{fieldError('checklist')}</p>}
          </div>
        </fieldset>

        {error && <FormAlert>{(error.serverCode && known[error.serverCode]) || errorText(error)}</FormAlert>}
        <button type="submit" disabled={busy} className={buttonClass.primary}>
          {busy ? t('auth.busy') : sale ? t('post.submitSale') : t('post.submitDonation')}
        </button>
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

function Choice({ to, Icon, title, body }: { to: string; Icon: typeof HandIcon; title: string; body: string }) {
  return (
    <Link to={to} className="relative flex items-start gap-4 card p-5 transition hover:bg-muted">
      <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-ink">
        <Icon className="size-6" />
      </span>
      <span className="grid gap-1">
        <span className="text-title font-bold">{title}</span>
        <span className="text-text-2">{body}</span>
      </span>
    </Link>
  );
}
