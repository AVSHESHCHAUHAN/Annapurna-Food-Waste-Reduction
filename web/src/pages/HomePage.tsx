import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAuth } from '../auth/context';
import { homeFor } from '../components/BottomNav';
import { BagIcon, CameraIcon, HandIcon, HeartIcon, QrIcon, StoreIcon } from '../components/icons';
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

/** Big, plain, phone-first: one message, three numbers, three steps, one invitation. */
export function HomePage() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const signedIn = status === 'signedIn';
  const home = homeFor(user?.accountType, MARKET_ENABLED);

  const primary = 'inline-flex min-h-touch items-center justify-center rounded-control px-6 font-bold transition-opacity active:opacity-80';

  return (
    <div className="pb-24">
      {/* 1. One message */}
      <section className="bg-hero text-on-hero">
        <div className="mx-auto grid w-full max-w-5xl items-center gap-10 px-4 py-12 md:grid-cols-[1.15fr_1fr] md:py-20">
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
                <Link to={home} className={`${primary} bg-on-hero text-hero`}>
                  {t('home.account')}
                </Link>
              ) : (
                <>
                  <Link to="/signup" className={`${primary} bg-on-hero text-hero`}>
                    {t('home.signUp')}
                  </Link>
                  <Link to="/login" className={`${primary} border-2 border-on-hero-muted/60 text-on-hero`}>
                    {t('home.logIn')}
                  </Link>
                </>
              )}
            </div>
            <p className="mt-6 text-caption text-on-hero-muted">{t('home.trust')}</p>
          </div>
          <HeroPreview />
        </div>
      </section>

      {/* 2. Why it matters */}
      <section aria-labelledby="why-title" className="mx-auto w-full max-w-5xl px-4 pt-12">
        <h2 id="why-title" className="text-h2 font-bold">
          {t('home.whyTitle')}
        </h2>
        <dl className="mt-5 grid gap-3 sm:grid-cols-3">
          {STATS.map((s) => (
            <div key={s} className="rounded-card border border-border bg-card p-5">
              <dt className="sr-only">{t(`home.stats.${s}.label`)}</dt>
              <dd>
                <span className="block text-h1 font-extrabold text-primary-ink">{t(`home.stats.${s}.value`)}</span>
                <span className="mt-1 block text-text-2">{t(`home.stats.${s}.label`)}</span>
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-caption text-text-2">{t('home.statsSource')}</p>
      </section>

      {/* 3. How it works */}
      <section aria-labelledby="how-title" className="mx-auto w-full max-w-5xl px-4 pt-12">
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
      <section aria-labelledby="who-title" className="mx-auto w-full max-w-5xl px-4 pt-12">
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
        <section className="mx-auto w-full max-w-5xl px-4 pt-12">
          <div className="flex flex-col items-start gap-4 rounded-card bg-primary-soft p-6 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-h2 font-bold text-primary-ink">{t('home.ctaTitle')}</h2>
              <p className="mt-1 text-primary-ink">{t('home.ctaBody')}</p>
            </div>
            <Link to="/signup" className={`${primary} bg-primary text-on-primary`}>
              {t('home.signUp')}
            </Link>
          </div>
        </section>
      )}

      <footer className="mx-auto mt-12 flex w-full max-w-5xl flex-wrap items-center gap-x-6 px-4 text-caption text-text-2">
        <Link to="/pricing" className="inline-flex min-h-touch items-center underline underline-offset-4">
          {t('pricing.link')}
        </Link>
        <Link to="/support" className="inline-flex min-h-touch items-center underline underline-offset-4">
          {t('nav.support')}
        </Link>
        <span>{t('home.footer')}</span>
      </footer>
    </div>
  );
}

/** What the app looks like: an example listing and a pickup code (not live data). */
function HeroPreview() {
  const { t } = useTranslation();
  return (
    <figure className="relative mx-auto w-full max-w-sm" aria-label={t('home.previewLabel')}>
      <Card className="rotate-[-2deg]">
        <div className="flex items-center gap-2">
          <Pill tone="donate">{t('market.kind.donation')}</Pill>
          <Pill tone="warn">{t('market.safeFor', { time: t('market.time.hours', { hours: 3 }) })}</Pill>
        </div>
        <p className="mt-3 text-title font-bold">{t('home.previewTitle')}</p>
        <p className="text-caption text-text-2">{t('home.previewMeta')}</p>
        <div className="mt-3 flex items-center justify-between">
          <span className="font-bold text-donate">{t('market.free')}</span>
          <span className="text-caption font-semibold">{t('market.servingsLeft', { count: 40 })}</span>
        </div>
      </Card>
      <Card className="-mt-4 ml-auto w-3/4 rotate-[3deg]">
        <p className="text-caption font-semibold text-text-2">{t('orders.showCode')}</p>
        <p className="mt-1 text-h1 font-extrabold tracking-[0.3em] text-primary-ink">4821</p>
      </Card>
      <figcaption className="mt-3 text-center text-caption text-on-hero-muted">{t('home.previewCaption')}</figcaption>
    </figure>
  );
}

function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-card bg-card p-4 text-text shadow-xl ${className}`}>{children}</div>;
}

function Pill({ tone, children }: { tone: 'donate' | 'warn'; children: ReactNode }) {
  const colours = tone === 'donate' ? 'bg-donate-soft text-donate' : 'bg-warn-soft text-warn';
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-caption font-bold ${colours}`}>{children}</span>;
}
