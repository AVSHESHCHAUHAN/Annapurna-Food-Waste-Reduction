import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import binLarge from '../assets/home/food-bin-960.webp';
import binSmall from '../assets/home/food-bin-640.webp';
import thaliLarge from '../assets/home/thali-1200.webp';
import thaliSmall from '../assets/home/thali-640.webp';
import { useAuth } from '../auth/context';
import { container } from '../components/Page';
import { homeFor } from '../components/BottomNav';
import { DonateButton } from '../components/DonateButton';
import { ImpactStrip } from '../components/ImpactStrip';
import { BagIcon, CameraIcon, HandIcon, HeartIcon, PlayIcon, QrIcon, StoreIcon } from '../components/icons';
import { FILM_EMBED_URL, FILM_WATCH_URL } from '../lib/film';
import { MARKET_ENABLED } from '../services/api/market';

const STEPS = [
  { key: 'post', Icon: CameraIcon },
  { key: 'claim', Icon: HandIcon },
  { key: 'handover', Icon: QrIcon },
] as const;
const AUDIENCES = [
  { key: 'business', Icon: StoreIcon },
  { key: 'ngo', Icon: HeartIcon },
  { key: 'everyone', Icon: BagIcon },
] as const;
const STATS = ['hungry', 'wasted', 'value'] as const;

/**
 * Every photo on this page and what its licence asks of us: the title, the
 * author, a link to the source and a link to the licence (checked on
 * Wikimedia Commons, 2026-11-24). Both were resized and re-saved as WebP.
 */
const PHOTO_CREDITS = [
  {
    title: 'Thali',
    author: 'fabulousfabs',
    source: 'https://commons.wikimedia.org/wiki/File:%277%27_An_Eastern_Indian_Thali,_traditional_style_of_serving_food_in_India.jpg',
    licence: 'CC BY 2.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/2.0/',
  },
  {
    title: 'Trashed vegetables in Luxembourg',
    author: 'OpenIDUser2',
    source: 'https://commons.wikimedia.org/wiki/File:Trashed_vegetables_in_Luxembourg.jpeg',
    // GFDL 1.2 "or any later version": the licence text must travel with the
    // photo, so a copy is served from our own site.
    licence: 'GFDL 1.2+',
    licenceUrl: '/licences/gfdl-1.3.txt',
  },
] as const;

const button = 'inline-flex min-h-touch items-center justify-center rounded-control px-6 font-bold transition-opacity active:opacity-80';

/** Big, plain, phone-first: one message, a real meal, the numbers, three steps, one invitation. */
export function HomePage() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const signedIn = status === 'signedIn';
  const home = homeFor(user?.accountType, MARKET_ENABLED, user?.isAdmin);

  return (
    <div className="pb-40 lg:pb-28">
      {/* 1. One message, and the food it is about */}
      <section className="overflow-hidden bg-hero text-on-hero">
        <div className={`${container('wide')} grid items-center gap-10 py-12 md:grid-cols-[1.1fr_1fr] md:py-20`}>
          <div>
            <p className="inline-flex rounded-full border border-on-hero-muted/40 px-3 py-1 text-caption font-semibold text-on-hero-muted">
              {t('home.eyebrow')}
            </p>
            <h1 className="mt-5 text-display font-extrabold tracking-tight">
              {t('home.heroLine1')}
              <br />
              <span className="text-hero-accent">{t('home.heroLine2')}</span>
            </h1>
            <p className="mt-5 max-w-xl text-title text-on-hero-muted">{t('home.heroBody')}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              {signedIn ? (
                <Link to={home} className={`${button} bg-on-hero text-hero`}>
                  {t('home.account')}
                </Link>
              ) : (
                <>
                  <Link to="/signup" className={`${button} bg-on-hero text-hero`}>
                    {t('home.signUp')}
                  </Link>
                  <Link to="/login" className={`${button} border-2 border-on-hero-muted/60 text-on-hero`}>
                    {t('home.logIn')}
                  </Link>
                </>
              )}
            </div>
            <p className="mt-6 text-caption text-on-hero-muted">{t('home.trust')}</p>
          </div>
          <HeroPhoto />
        </div>
      </section>

      {/* 1b. What has been saved so far: live, from completed pickups */}
      <div className={`${container('wide')} pt-10`}>
        <ImpactStrip />
      </div>

      {/* 2. Why it matters: the numbers, and the film they come from */}
      <section aria-labelledby="why-title" className={`${container('wide')} pt-12`}>
        <h2 id="why-title" className="text-h2 font-bold">
          {t('home.whyTitle')}
        </h2>
        <div className="mt-5 grid gap-6 md:grid-cols-[2fr_3fr] md:items-center">
          <div>
            <ul className="grid gap-3">
              {STATS.map((s) => (
                <li key={s} className="rounded-card border border-border bg-card px-5 py-4">
                  <span className="block text-h1 font-extrabold text-primary-ink">{t(`home.stats.${s}.value`)}</span>
                  <span className="block text-text-2">{t(`home.stats.${s}.label`)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-caption text-text-2">{t('home.statsSource')}</p>
          </div>
          <Film />
        </div>
      </section>

      {/* 3. How it works */}
      <section aria-labelledby="how-title" className={`${container('wide')} pt-12`}>
        <h2 id="how-title" className="text-h2 font-bold">
          {t('home.howTitle')}
        </h2>
        <ol className="mt-5 grid gap-3 md:grid-cols-3">
          {STEPS.map(({ key, Icon }, index) => (
            <li key={key} className="flex gap-4 rounded-card border border-border bg-card p-5 md:flex-col">
              <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-ink" aria-hidden="true">
                <Icon className="size-6" />
              </span>
              <span>
                <span className="text-caption font-bold text-text-2">{t('home.stepNumber', { n: index + 1 })}</span>
                <span className="block text-title font-bold">{t(`home.steps.${key}.title`)}</span>
                <span className="mt-1 block text-text-2">{t(`home.steps.${key}.body`)}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* 4. Who it is for */}
      <section aria-labelledby="who-title" className={`${container('wide')} pt-12`}>
        <h2 id="who-title" className="text-h2 font-bold">
          {t('home.whoTitle')}
        </h2>
        <ul className="mt-5 grid gap-3 md:grid-cols-3">
          {AUDIENCES.map(({ key, Icon }) => (
            <li key={key} className="rounded-card border border-border bg-card p-5">
              <Icon className="size-7 text-saffron" />
              <h3 className="mt-3 text-title font-bold">{t(`home.who.${key}.title`)}</h3>
              <p className="mt-1 text-text-2">{t(`home.who.${key}.body`)}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* 5. One invitation */}
      {!signedIn && (
        <section className={`${container('wide')} pt-12`}>
          <div className="flex flex-col items-start gap-4 rounded-card bg-primary-soft p-6 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-h2 font-bold text-primary-ink">{t('home.ctaTitle')}</h2>
              <p className="mt-1 text-primary-ink">{t('home.ctaBody')}</p>
            </div>
            <Link to="/signup" className={`${button} bg-primary text-on-primary`}>
              {t('home.signUp')}
            </Link>
          </div>
        </section>
      )}

      <footer className={`${container('wide')} mt-12 text-caption text-text-2`}>
        <div className="flex flex-wrap items-center gap-x-6">
          <Link to="/pricing" className="inline-flex min-h-touch items-center underline underline-offset-4">
            {t('pricing.link')}
          </Link>
          <Link to="/support" className="inline-flex min-h-touch items-center underline underline-offset-4">
            {t('nav.support')}
          </Link>
          <span>{t('home.footer')}</span>
        </div>
        <PhotoCredits />
      </footer>
      <DonateButton />
    </div>
  );
}

/** A real meal, with an example listing for it laid over the corner. */
function HeroPhoto() {
  const { t } = useTranslation();
  return (
    <figure className="mx-auto w-full max-w-md">
      <img
        src={thaliSmall}
        srcSet={`${thaliSmall} 640w, ${thaliLarge} 1200w`}
        sizes="(min-width: 768px) 28rem, calc(100vw - 2rem)"
        alt={t('home.photoAlt')}
        fetchPriority="high"
        decoding="async"
        className="aspect-[4/3] w-full rounded-card bg-on-hero/10 object-cover shadow-xl"
      />
      <div role="group" aria-label={t('home.previewLabel')} className="relative mx-3 -mt-14 rotate-[-1.5deg] rounded-card bg-card p-4 text-text shadow-xl sm:mr-auto sm:w-80">
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone="donate">{t('market.kind.donation')}</Pill>
          <Pill tone="warn">{t('market.safeFor', { time: t('market.time.hours', { hours: 3 }) })}</Pill>
        </div>
        <p className="mt-3 text-title font-bold">{t('home.previewTitle')}</p>
        <p className="text-caption text-text-2">{t('home.previewMeta')}</p>
        <div className="mt-3 flex items-center justify-between">
          <span className="font-bold text-donate">{t('market.free')}</span>
          <span className="text-caption font-semibold">{t('market.servingsLeft', { count: 40 })}</span>
        </div>
      </div>
      <figcaption className="mt-4 text-center text-caption text-on-hero-muted">{t('home.previewCaption')}</figcaption>
    </figure>
  );
}

/**
 * FSSAI's film. Until the visitor taps play this is our own picture and
 * button; only then does the YouTube player load (privacy: no third party
 * sees a visitor who did not choose to watch).
 */
function Film() {
  const { t } = useTranslation();
  const [playing, setPlaying] = useState(false);
  return (
    <figure>
      <div className="relative -mx-4 aspect-video overflow-hidden bg-scrim shadow-md sm:mx-0 sm:rounded-card">
        {playing ? (
          <iframe
            src={FILM_EMBED_URL}
            title={t('home.film.frameTitle')}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="absolute inset-0 size-full"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={t('home.film.play')}
            className="group absolute inset-0 size-full text-left focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-hero-accent"
          >
            <img
              src={binSmall}
              srcSet={`${binSmall} 640w, ${binLarge} 960w`}
              sizes="(min-width: 768px) 38rem, 100vw"
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 size-full object-cover"
            />
            <span aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-scrim/90 via-scrim/55 to-scrim/20" />
            <span
              aria-hidden="true"
              className="absolute top-[42%] left-1/2 flex size-16 -translate-1/2 items-center justify-center rounded-full bg-on-hero text-hero shadow-lg transition-transform group-hover:scale-105 group-active:scale-95"
            >
              <PlayIcon className="size-8 translate-x-0.5" />
            </span>
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 p-4 text-on-hero">
              <span className="block text-title font-bold">{t('home.film.title')}</span>
              <span className="block text-caption text-on-hero-muted">{t('home.film.by')}</span>
            </span>
          </button>
        )}
      </div>
      <figcaption className="flex flex-wrap items-center gap-x-3 text-caption text-text-2">
        <span>{t('home.film.note')}</span>
        <a
          href={FILM_WATCH_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-touch items-center font-semibold text-primary-ink underline underline-offset-4"
        >
          {t('home.film.open')}
        </a>
      </figcaption>
    </figure>
  );
}

/** Credits the licences require. Links stay 44 px tall: they are tapped on phones too. */
function PhotoCredits() {
  const { t } = useTranslation();
  const link = 'inline-flex min-h-touch items-center underline underline-offset-2';
  return (
    <div className="mt-2">
      <p>{t('home.credits.photos')}</p>
      <ul>
        {PHOTO_CREDITS.map((photo) => (
          <li key={photo.source} className="flex flex-wrap items-center gap-x-4">
            <a href={photo.source} target="_blank" rel="noopener noreferrer" className={link}>
              {`${photo.title}, ${photo.author}`}
            </a>
            <a href={photo.licenceUrl} target="_blank" rel="noopener noreferrer" className={link}>
              {photo.licence}
            </a>
          </li>
        ))}
      </ul>
      <p>{t('home.credits.film')}</p>
    </div>
  );
}

function Pill({ tone, children }: { tone: 'donate' | 'warn'; children: ReactNode }) {
  const colours = tone === 'donate' ? 'bg-donate-soft text-donate' : 'bg-warn-soft text-warn';
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-caption font-bold ${colours}`}>{children}</span>;
}
