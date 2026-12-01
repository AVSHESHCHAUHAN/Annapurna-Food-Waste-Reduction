import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { useAuth } from '../../auth/context';
import { useErrorText } from '../../auth/useSubmit';
import { FormAlert } from '../../components/Field';
import { Badge, BestBefore, FoodMark, FreshnessBadge, isPacks, KindBadge, Price, Stepper, useAmount, useLeftLabel, usePosition, useTimeLeft, type Loadable } from '../../components/market';
import { Page } from '../../components/Page';
import { RatingLine } from '../../components/quality';
import { buttonClass } from '../../components/ui';
import { rupees } from '../../lib/fees';
import { marketApi, MARKET_ENABLED, type NearbyListing } from '../../services/api/market';
import { AuthError } from '../../services/api/types';

export function ListingPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const leftLabel = useLeftLabel();
  const amount = useAmount();
  const navigate = useNavigate();
  const { status, user } = useAuth();
  const { center, state: where } = usePosition();
  const [load, setLoad] = useState<Loadable<NearbyListing>>({ state: 'loading' });
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthError | null>(null);
  const errorText = useErrorText();

  useEffect(() => {
    if (where === 'asking') return;
    let alive = true;
    marketApi
      .listing(id, center)
      .then((data) => alive && setLoad({ state: 'ready', data }))
      .catch(() => alive && setLoad({ state: 'failed' }));
    return () => {
      alive = false;
    };
  }, [id, center, where]);

  const listing = load.state === 'ready' ? load.data : null;
  const pickupLeft = useTimeLeft(listing?.pickupUntil ?? new Date().toISOString());

  if (!MARKET_ENABLED) return <Navigate to="/account" replace />;
  if (status === 'signedOut') return <Navigate to="/login" replace />;

  if (load.state !== 'ready' || !listing) {
    return (
      <Page width="wide">
        {load.state === 'failed' ? <FormAlert>{t('listing.failed')}</FormAlert> : <p role="status">{t('discover.loading')}</p>}
      </Page>
    );
  }

  const donation = listing.kind === 'donation';
  const canClaim =
    user &&
    (donation
      ? user.accountType === 'ngo' && user.verificationStatus === 'verified'
      : user.accountType === 'buyer' || user.accountType === 'ngo');
  const available = listing.remainingQuantity > 0 && listing.status === 'active';

  const claim = async () => {
    setBusy(true);
    setError(null);
    try {
      const made = await marketApi.claim(listing.id, quantity);
      navigate(`/orders?new=${made.id}`);
    } catch (err) {
      setError(err instanceof AuthError ? err : new AuthError('server'));
    } finally {
      setBusy(false);
    }
  };

  const claimError = (err: AuthError) => {
    const known: Record<string, string> = {
      not_enough_left: t('listing.notEnoughLeft'),
      already_claimed: t('listing.alreadyClaimed'),
      not_verified: t('listing.verifyFirst'),
      wrong_role: t('listing.wrongRole'),
    };
    return (err.serverCode && known[err.serverCode]) || errorText(err);
  };

  return (
    <Page width="wide">
      {/* Laptops: photos on the left, everything to decide on the right. */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start">
        <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto rounded-card lg:sticky lg:top-20">
          {listing.photos.map((src, i) => (
            <img key={src} src={src} alt={t('listing.photo', { n: i + 1 })} className="aspect-[4/3] w-full shrink-0 snap-center bg-muted object-cover" />
          ))}
        </div>
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <KindBadge kind={listing.kind} />
            {listing.ownerType === 'buyer' && <Badge tone="primary">{t('donate.fromHome')}</Badge>}
            {isPacks(listing) && listing.bestBefore ? <BestBefore date={listing.bestBefore} /> : <FreshnessBadge until={listing.availableUntil} />}
            <FoodMark type={listing.foodType} />
          </div>
          <h1 className="text-h1 font-extrabold">{listing.title}</h1>
          <p className="text-text-2">
            {/* A business has a page; a household does not (and shows its first name only). */}
            {listing.ownerType === 'business' ? (
              <Link to={`/b/${listing.ownerId}`} className="font-semibold text-text underline-offset-4 hover:underline">
                {listing.ownerName}
              </Link>
            ) : (
              <span className="font-semibold text-text">{listing.ownerName}</span>
            )}
            {listing.ownerVerified && (
              <>
                {' '}
                · <span className="font-semibold text-primary-ink">{t('listing.verified')}</span>
              </>
            )}
          </p>
          {listing.ownerRating && listing.ownerRating.count > 0 && (
            <p>
              <RatingLine rating={listing.ownerRating} />
            </p>
          )}
          <Price price={listing.price} originalPrice={listing.originalPrice} per={listing} />
          {listing.description && <p>{listing.description}</p>}

          <dl className="grid grid-cols-2 gap-3 card p-4">
            <div>
              <dt className="text-caption text-text-2">{t('listing.left')}</dt>
              <dd className="font-semibold">{leftLabel(listing)}</dd>
            </div>
            <div>
              <dt className="text-caption text-text-2">{t('listing.pickupBy')}</dt>
              <dd className="font-semibold">{pickupLeft}</dd>
            </div>
            <div>
              <dt className="text-caption text-text-2">{t('listing.where')}</dt>
              <dd className="font-semibold">
                {listing.area} · {t('market.kmAway', { km: listing.distanceKm.toFixed(1) })}
              </dd>
            </div>
            {isPacks(listing) ? (
              <div>
                <dt className="text-caption text-text-2">{t('donate.kindLabel')}</dt>
                <dd className="font-semibold">{t(`donate.kinds.${listing.itemKind as 'packaged' | 'grocery'}`)}</dd>
              </div>
            ) : (
              <>
                <div>
                  <dt className="text-caption text-text-2">{t('listing.packing')}</dt>
                  <dd className="font-semibold">{listing.packed ? t('listing.packed') : t('listing.bringContainers')}</dd>
                </div>
                <div>
                  <dt className="text-caption text-text-2">{t('listing.temperature')}</dt>
                  <dd className="font-semibold">{t(`post.temperature.${listing.temperature}`)}</dd>
                </div>
              </>
            )}
            {listing.offer && (
              <div>
                <dt className="text-caption text-text-2">{t('food.offerLabel')}</dt>
                <dd className="font-semibold">
                  {t(`food.offers.${listing.offer}`)}
                  {listing.offerNote ? ` · ${listing.offerNote}` : ''}
                </dd>
              </div>
            )}
            {!!listing.tags?.length && (
              <div>
                <dt className="text-caption text-text-2">{t('food.tagsLabel')}</dt>
                <dd className="font-semibold">{listing.tags.map((tag) => t(`food.tags.${tag}`)).join(', ')}</dd>
              </div>
            )}
            <div>
              <dt className="text-caption text-text-2">{t('listing.allergens')}</dt>
              <dd className="font-semibold">
                {listing.allergens.length ? listing.allergens.map((a) => t(`post.allergen.${a}`)).join(', ') : t('listing.noAllergens')}
              </dd>
            </div>
          </dl>
          <p className="text-caption text-text-2">{t('listing.addressHidden')}</p>

          {!available ? (
            <Badge tone="neutral">{t('listing.allTaken')}</Badge>
          ) : canClaim ? (
            <div className="grid gap-3 rounded-card border-2 border-primary bg-card p-4">
              <p className="font-semibold">{t('listing.howMany')}</p>
              <Stepper value={quantity} min={1} max={listing.remainingQuantity} onChange={setQuantity} label={t('listing.howMany')} />
              {!donation && (
                <p>
                  {t('listing.total')}: <strong>{rupees(listing.price * quantity)}</strong> · {t('listing.payAtPickup')}
                </p>
              )}
              {error && <FormAlert>{claimError(error)}</FormAlert>}
              <button type="button" disabled={busy} onClick={() => void claim()} className={buttonClass.primary}>
                {busy ? t('auth.busy') : donation ? t('listing.claimAmount', { amount: amount(listing, quantity) }) : t('listing.reserveAmount', { amount: amount(listing, quantity) })}
              </button>
            </div>
          ) : donation && user?.accountType === 'ngo' ? (
            <FormAlert tone="info">
              {t('listing.verifyFirst')}{' '}
              <Link to="/get-verified" className="underline">
                {t('auth.account.getVerified')}
              </Link>
            </FormAlert>
          ) : (
            <FormAlert tone="info">{donation ? t('listing.ngoOnly') : t('listing.wrongRole')}</FormAlert>
          )}
        </div>
      </div>
    </Page>
  );
}
