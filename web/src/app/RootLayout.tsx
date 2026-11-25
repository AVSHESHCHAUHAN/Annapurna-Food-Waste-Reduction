import { Navigate, Outlet, useLocation } from 'react-router';
import { BottomNav } from '../components/BottomNav';
import { DemoBanner } from '../components/DemoBanner';
import { MARKET_ENABLED } from '../services/api/market';
import { Header } from '../components/Header';
import { SideNav } from '../components/SideNav';
import { OfflineBanner } from '../components/OfflineBanner';
import { UpdatePrompt } from '../components/UpdatePrompt';
import { hasChosenLanguage } from '../i18n';

export function RootLayout() {
  const location = useLocation();

  // First visit: the language screen comes before anything else, so nobody
  // has to find a language setting written in a language they can't read.
  if (!hasChosenLanguage() && location.pathname !== '/language') {
    return <Navigate to="/language" replace state={{ from: location.pathname + location.search }} />;
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <DemoBanner />
      <div className="flex flex-1">
        {MARKET_ENABLED && <SideNav />}
        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
      <div className="safe-bottom pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 px-4 pb-4">
        <OfflineBanner />
        <UpdatePrompt />
      </div>
      {MARKET_ENABLED && <BottomNav />}
    </div>
  );
}
