import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useAuth } from '../auth/context';
import { MARKET_ENABLED } from '../services/api/market';
import { HeartIcon } from './icons';

/** Floats over the home page; sits above the bottom menu bar when there is one. */
export function DonateButton() {
  const { t } = useTranslation();
  const { status } = useAuth();
  const aboveMenu = MARKET_ENABLED && status === 'signedIn';
  return (
    <Link
      to="/support"
      aria-label={t('home.donateLabel')}
      className={`fixed right-4 z-10 inline-flex min-h-touch items-center gap-2 rounded-full bg-saffron px-5 font-bold text-on-saffron shadow-xl transition-transform hover:scale-105 active:scale-95 sm:right-6 lg:bottom-6 ${aboveMenu ? 'bottom-24' : 'bottom-6'}`}
    >
      <HeartIcon className="size-5" />
      {t('home.donate')}
    </Link>
  );
}
