import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

export function OfflineBanner() {
  const { t } = useTranslation();
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  if (online) return null;

  return (
    <p role="status" className="pointer-events-auto w-full max-w-md rounded-card border border-border bg-warn-soft px-4 py-3 text-caption font-semibold text-warn shadow-lg">
      {t('offline.message')}
    </p>
  );
}
