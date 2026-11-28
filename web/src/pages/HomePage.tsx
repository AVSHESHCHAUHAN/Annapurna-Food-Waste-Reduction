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
import { ArrowRightIcon, BagIcon, CameraIcon, CheckIcon, HandIcon, HeartIcon, PlayIcon, QrIcon, StoreIcon } from '../components/icons';
import { FILM_EMBED_URL, FILM_WATCH_URL } from '../lib/film';
import { MARKET_ENABLED } from '../services/api/market';

const STEPS = [
  { key: 'post', Icon: CameraIcon },
  { key: 'claim', Icon: HandIcon },
  { key: 'handover', Icon: QrIcon },
] as const;
const AUDIENCES = [
  { key: 'business', Icon: StoreIcon, to: '/signup?as=business' },
  { key: 'ngo', Icon: HeartIcon, to: '/signup?as=ngo' },
  { key: 'everyone', Icon: BagIcon, to: '/signup' },
] as const;
const TRUST = ['free', 'verified', 'code'] as const;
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

const button = 'inline-flex min-h-touch items-center justify-center gap-2 rounded-control px-6 font-bold transition active:scale-[0.98]';

/** Phone-first: one message and a real meal, the live impact, why, how, who, one invitation. */
export function HomePage() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const signedIn = status === 'signedIn';
  const home = homeFor(user?.accountType, MARKET_ENABLED, user?.isAdmin);

  return (
    <div className="pb-40 lg:pb-28">
      {/* 1. One message, and the food it is about */}
      <section className="relative isolate overflow-hidden bg-hero text-on-hero">
        {/* Soft light behind the words and the photo: decoration only. */}
        <span aria-hidden="true" className="absolute -top-40 -left-32 -z-10 size-[28rem] rounded-full bg-hero-accent/10 blur-3xl" />
        <span aria-hidden="true" className="absolute -right-24 bottom-0 -z-10 size-[24rem] rounded-full bg-on-hero/10 blur-3xl" />
        <div className={`${container('wide')} grid items-center gap-12 pt-12 pb-28 md:grid-cols-[1.15fr_1fr] md:pt-20 md:pb-36`}>
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-on-hero/10 px-3 py-1 text-caption font-semibold text-on-hero-muted ring-1 ring-on-hero-muted/30">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-hero-accent" />
              {t('home.eyebrow')}
            </p>
            <h1 className="mt-6 text-display font-extrabold tracking-tight">
              {t('home.heroLine1')}
              <br />
              <span className="text-hero-accent">{t('home.heroLine2')}</span>
            </h1>
            <p className="mt-6 max-w-xl text-title text-on-hero-muted">{t('home.heroBody')}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              {signedIn ? (
                <Link to={home} className={`${button} bg-on-hero text-hero shadow-raised`}>
                  {t('home.account')}
                  <ArrowRightIcon className="size-5" />
                </Link>
              ) : (
                <>
                  <Link to="/signup" className={`${button} bg-on-hero text-hero shadow-raised`}>
                    {t('home.signUp')}
                    <ArrowRightIcon className="size-5" />
                  </Link>
                  <Link to="/login" className={`${button} text-on-hero ring-1 ring-on-hero-muted/60 hover:bg-on-hero/10`}>
                    {t('home.logIn')}
                  </Link>
                </>
              )}
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-caption font-semibold text-on-hero-muted">
              {TRUST.map((key) => (
                <li key={key} className="inline-flex items-center gap-1.5">
                  <CheckIcon className="size-4 text-hero-accent" />
                  {t(`home.trustPoints.${key}`)}
                </li>
              ))}
            </ul>
          </div>
          <HeroPhoto />
        </div>
      </section>

      {/* 2. What has been saved so far: live, raised over the hero's edge */}
      <div className={`${container('wide')} relative z-10 -mt-16 md:-mt-20`}>
        <div className="card p-5 shadow-raised sm:p-8">
          <ImpactStrip />
        </div>
      </div>

      {/* 3. Why it matters: the numbers, and the film they come from */}
      <section aria-labelledby="why-title" className={`${container('wide')} pt-16 md:pt-24`}>
        <SectionHead id="why-title" eyebrow={t('home.whyEyebrow')} title={t('home.whyTitle')} />
        <div className="mt-8 grid gap-8 md:grid-cols-[2fr_3fr] md:items-center">
          <div>
            <dl className="card divide-y divide-border">
              {STATS.map((s) => (
                <div key={s} className="flex flex-col px-5 py-4">
                  <dt className="text-text-2">{t(`home.stats.${s}.label`)}</dt>
                  <dd className="order-first text-h1 font-extrabold tracking-tight text-primary-ink">{t(`home.stats.${s}.value`)}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-caption text-text-2">{t('home.statsSource')}</p>
          </div>
          <Film />
        </div>
      </section>

      {/* 4. How it works: three steps, joined */}
      <section aria-labelledby="how-title" className={`${container('wide')} pt-16 md:pt-24`}>
        <SectionHead id="how-title" eyebrow={t('home.howEyebrow')} title={t('home.howTitle')} />
        <ol className="mt-8 grid gap-6 md:grid-cols-3 md:gap-8">
          {STEPS.map(({ key, Icon }, index) => (
            <li key={key} className="relative flex gap-4 md:flex-col">
              <div className="flex shrink-0 flex-col items-center md:flex-row">
                <span className="inline-flex size-12 items-center justify-center rounded-full bg-primary text-title font-extrabold text-on-primary shadow-card">
                  {index + 1}
                </span>
                {/* The line to the next step: down on phones, across on laptops. */}
                {index < STEPS.length - 1 && <span aria-hidden="true" className="mt-2 w-px flex-1 bg-border md:mt-0 md:ml-4 md:h-px md:w-auto" />}
              </div>
              <div className="pb-2">
                <p className="flex items-center gap-2 text-caption font-bold text-text-2">
                  <Icon className="size-4" />
                  {t('home.stepNumber', { n: index + 1 })}
                </p>
                <h3 className="mt-1 text-title font-bold">{t(`home.steps.${key}.title`)}</h3>
                <p className="mt-1 text-text-2">{t(`home.steps.${key}.body`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* 5. Who it is for, each with its own way in */}
      <section aria-labelledby="who-title" className={`${container('wide')} pt-16 md:pt-24`}>
        <SectionHead id="who-title" eyebrow={t('home.whoEyebrow')} title={t('home.whoTitle')} />
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {AUDIENCES.map(({ key, Icon, to }) => (
            <li key={key} className="card flex flex-col p-6">
              <span aria-hidden="true" className="inline-flex size-12 items-center justify-center rounded-control bg-primary-soft text-primary-ink">
                <Icon className="size-6" />
              </span>
              <h3 className="mt-4 text-title font-bold">{t(`home.who.${key}.title`)}</h3>
              <p className="mt-1 flex-1 text-text-2">{t(`home.who.${key}.body`)}</p>
              {!signedIn && (
                <Link to={to} className="mt-4 inline-flex min-h-touch items-center gap-2 self-start font-bold text-primary-ink underline-offset-4 hover:underline">
                  {t(`home.who.${key}.cta`)}
                  <ArrowRightIcon className="size-4" />
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* 6. One invitation */}
      {!signedIn && (
        <section className={`${container('wide')} pt-16 md:pt-24`}>
          <div className="relative isolate overflow-hidden rounded-card bg-hero p-8 text-on-hero shadow-raised md:p-12">
            <span aria-hidden="true" className="absolute -top-24 -right-16 -z-10 size-80 rounded-full bg-hero-accent/15 blur-3xl" />
            <div className="flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">
              <div className="max-w-xl">
                <h2 className="text-h1 font-extrabold tracking-tight">{t('home.ctaTitle')}</h2>
                <p className="mt-2 text-on-hero-muted">{t('home.ctaBody')}</p>
              </div>
              <Link to="/signup?as=business" className={`${button} shrink-0 bg-on-hero text-hero shadow-raised`}>
                {t('home.ctaButton')}
                <ArrowRightIcon className="size-5" />
              </Link>
            </div>
          </div>
        </section>
      )}

      <footer className="mt-16 border-t border-border md:mt-24">
        <div className={`${container('wide')} grid gap-6 py-10 text-caption text-text-2 md:grid-cols-[1fr_auto]`}>
          <div className="flex items-center gap-3">
            <img src="/logo-96.png" alt="" width={40} height={40} className="size-10 rounded-full bg-logo-tile ring-1 ring-border" />
            <div>
              <p className="text-body font-extrabold text-text">{t('app.name')}</p>
              <p>{t('app.tagline')}</p>
            </div>
          </div>
          <nav aria-label={t('home.footerNav')} className="flex flex-wrap items-center gap-x-6">
            <Link to="/pricing" className="inline-flex min-h-touch items-center font-semibold text-text hover:underline">
              {t('pricing.link')}
            </Link>
            <Link to="/support" className="inline-flex min-h-touch items-center font-semibold text-text hover:underline">
              {t('nav.support')}
            </Link>
          </nav>
          <div className="border-t border-border pt-4 md:col-span-2">
            <PhotoCredits />
          </div>
        </div>
      </footer>
      <DonateButton />
    </div>
  );
}

/** An eyebrow, then the section title: the same rhythm in every section. */
function SectionHead({ id, eyebrow, title }: { id: string; eyebrow: string; title: string }) {
  return (
    <div className="max-w-2xl">
      <p className="text-caption font-bold tracking-wide text-primary-ink uppercase">{eyebrow}</p>
      <h2 id={id} className="mt-2 text-h1 font-extrabold tracking-tight">
        {title}
      </h2>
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
