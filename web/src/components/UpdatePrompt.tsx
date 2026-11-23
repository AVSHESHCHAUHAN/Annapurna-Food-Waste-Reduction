import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { buttonClass } from './ui';

/**
 * Registers the service worker (offline support + install). When a new
 * version is deployed, asks before reloading: an automatic reload could
 * wipe something the person is in the middle of typing.
 */
export function UpdatePrompt() {
  const { t } = useTranslation();
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error) {
      console.error('Service worker registration failed', error);
    },
  });

  if (!needRefresh) return null;

  return (
    <div role="status" className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-card border border-border bg-card px-4 py-3 shadow-lg">
      <p className="flex-1 text-caption font-semibold">{t('update.message')}</p>
      <button type="button" className={buttonClass.primary} onClick={() => void updateServiceWorker(true)}>
        {t('update.action')}
      </button>
    </div>
  );
}
