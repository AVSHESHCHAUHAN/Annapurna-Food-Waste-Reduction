import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAuth } from '../auth/context';
import { buttonClass } from '../components/ui';

const STEPS = ['post', 'claim', 'handover'] as const;
const AUDIENCES = ['business', 'ngo', 'everyone'] as const;

export function HomePage() {
  const { t } = useTranslation();
  const { status } = useAuth();

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-24">
      <section className="py-8">
        <h1 className="max-w-2xl text-h1 font-extrabold">{t('home.heroTitle')}</h1>
        <p className="mt-3 max-w-2xl text-text-2">{t('home.heroBody')}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          {status === 'signedIn' ? (
            <Link to="/account" className={buttonClass.primary}>
              {t('home.account')}
            </Link>
          ) : (
            <>
              <Link to="/signup" className={buttonClass.primary}>
                {t('home.signUp')}
              </Link>
              <Link to="/login" className={buttonClass.secondary}>
                {t('home.logIn')}
              </Link>
            </>
          )}
        </div>
      </section>

      <section aria-labelledby="how-title">
        <h2 id="how-title" className="text-h2 font-bold">
          {t('home.howTitle')}
        </h2>
        <ol className="mt-4 grid gap-3 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step} className="rounded-card border border-border bg-card p-4">
              <span className="inline-flex size-8 items-center justify-center rounded-full bg-primary-soft font-bold text-primary-ink" aria-hidden="true">
                {index + 1}
              </span>
              <h3 className="mt-3 text-title font-bold">{t(`home.steps.${step}.title`)}</h3>
              <p className="mt-1 text-text-2">{t(`home.steps.${step}.body`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="who-title" className="mt-10">
        <h2 id="who-title" className="text-h2 font-bold">
          {t('home.whoTitle')}
        </h2>
        <ul className="mt-4 grid gap-3 md:grid-cols-3">
          {AUDIENCES.map((audience) => (
            <li key={audience} className="rounded-card border border-border bg-card p-4">
              <h3 className="text-title font-bold">{t(`home.who.${audience}.title`)}</h3>
              <p className="mt-1 text-text-2">{t(`home.who.${audience}.body`)}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
