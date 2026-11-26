import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../auth/context';
import { ENV } from '../config/env';
import { alertsApi, AlertsSetupError, type AlertSettings, type AlertsState } from '../services/api/push';
import { AuthError } from '../services/api/types';
import { DEFAULT_CENTER, DEFAULT_RADIUS, RADII } from '../utils/geo';
import { FormAlert } from './Field';
import { Badge } from './market';
import { buttonClass } from './ui';

type Load = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; alerts: AlertsState };

/** Where the device is, asked only when the person turns alerts on. */
function here(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 }
    );
  });
}

/**
 * "Tell me when food is posted near me" (Web Push), for buyers and NGOs.
 * Each device has its own settings: distance, what kind, veg only.
 */
export function FoodAlerts() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const ngo = user?.accountType === 'ngo';
  // Everyone hears about their own orders; only those who may take food hear about food nearby.
  const eligible = !!user;
  const canNearby = ngo || user?.accountType === 'buyer';
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [settings, setSettings] = useState<AlertSettings>({ radiusKm: DEFAULT_RADIUS, donations: ngo, sales: user?.accountType === 'buyer', vegOnly: false, orders: true });
  /** What the server has for this device; the form differs from it until saved. */
  const [saved, setSaved] = useState<AlertSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!eligible) return;
    let alive = true;
    setLoad({ state: 'loading' });
    alertsApi
      .state()
      .then((alerts) => {
        if (!alive) return;
        setLoad({ state: 'ready', alerts });
        if (alerts.status === 'on') {
          setSettings(alerts.settings);
          setSaved(alerts.settings);
        }
      })
      .catch(() => alive && setLoad({ state: 'failed' }));
    return () => {
      alive = false;
    };
  }, [eligible, attempt]);

  if (!eligible) return null;
  const nearby = settings.donations || settings.sales;
  const alerts = load.state === 'ready' ? load.alerts : null;
  const on = alerts?.status === 'on';
  const renew = alerts?.status === 'off' && alerts.renew === true;
  const changed = !saved || JSON.stringify(saved) !== JSON.stringify(settings);

  const act = async (action: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (err) {
      if (err instanceof AuthError && err.serverCode === 'push_off') {
        setLoad({ state: 'ready', alerts: { status: 'serverOff' } });
        return;
      }
      if (!(err instanceof AuthError)) console.error(err);
      const text =
        err instanceof AlertsSetupError
          ? t(err.reason === 'worker' ? 'alerts.worker' : 'alerts.pushService')
          : err instanceof AuthError && err.code === 'tooMany'
            ? t('alerts.tooSoon')
            : err instanceof AuthError && err.code === 'network'
              ? t('alerts.offline')
              : t('alerts.failed');
      setMessage({ tone: 'error', text });
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    act(async () => {
      // The device's point matters only for food nearby; order notifications need none.
      const found = nearby ? await here() : null;
      if (nearby && !found) {
        setMessage({ tone: 'error', text: t('alerts.needLocation') });
        return;
      }
      const where = found ?? DEFAULT_CENTER;
      const result = await alertsApi.turnOn(settings, where, i18n.resolvedLanguage === 'hi' ? 'hi' : 'en');
      if (result === 'blocked') {
        setLoad({ state: 'ready', alerts: { status: 'blocked' } });
        return;
      }
      setLoad({ state: 'ready', alerts: { status: 'on', settings } });
      setSaved(settings);
      setMessage({ tone: 'info', text: on ? t('alerts.saved') : t('alerts.nowOn') });
    });

  const turnOff = () =>
    act(async () => {
      await alertsApi.turnOff();
      setSaved(null);
      setLoad({ state: 'ready', alerts: { status: 'off' } });
      setMessage({ tone: 'info', text: t('alerts.nowOff') });
    });

  const test = () =>
    act(async () => {
      const result = await alertsApi.test({ title: t('alerts.testTitle'), body: t('alerts.testBody') });
      if (result === 'sent') return setMessage({ tone: 'info', text: t('alerts.testSent') });
      if (result === 'refused') return setMessage({ tone: 'error', text: t('alerts.testRefused') });
      // Gone, or unknown to our server: this device hears nothing until it is turned on again.
      setSaved(null);
      setLoad({ state: 'ready', alerts: { status: 'off', renew: true } });
    });

  // Numbers only ("km" is in the heading), so all five fit on the smallest phone, in Hindi too.
  const step = (active: boolean) =>
    `inline-flex min-h-11 min-w-0 items-center justify-center rounded-full border-2 font-bold ${active ? 'border-primary bg-primary-soft text-primary-ink' : 'border-border bg-card text-text'}`;
  const tick = 'flex min-h-touch cursor-pointer items-center gap-3 font-semibold';
  const nothingChosen = !settings.orders && !nearby;

  return (
    <section aria-labelledby="alerts-title" className="rounded-card border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="alerts-title" className="text-h2 font-bold">
          {t('alerts.title')}
        </h2>
        {(alerts?.status === 'off' || on) && <Badge tone={on ? 'primary' : 'neutral'}>{on ? t('alerts.on') : t('alerts.off')}</Badge>}
      </div>
      <p className="mt-1 text-text-2">{t('alerts.intro')}</p>

      <div className="mt-4 grid gap-4">
        {load.state === 'loading' && (
          <p role="status" className="text-text-2">
            {t('alerts.loading')}
          </p>
        )}
        {load.state === 'failed' && (
          <div className="grid gap-3">
            <FormAlert>{t('alerts.loadFailed')}</FormAlert>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className={buttonClass.secondary}>
              {t('alerts.retry')}
            </button>
          </div>
        )}
        {alerts?.status === 'unsupported' && (
          <FormAlert tone="info">{alerts.inAppBrowser ? t('alerts.inApp') : alerts.needsHomeScreen ? t('alerts.homeScreenFirst') : t('alerts.unsupported')}</FormAlert>
        )}
        {alerts?.status === 'blocked' && <FormAlert tone="info">{t('alerts.blocked')}</FormAlert>}
        {alerts?.status === 'serverOff' && <FormAlert tone="info">{t('alerts.serverOff')}</FormAlert>}
        {renew && <FormAlert tone="info">{t('alerts.renew')}</FormAlert>}

        {(alerts?.status === 'off' || on) && (
          <>
            <label className={tick}>
              <input type="checkbox" checked={settings.orders} onChange={(e) => setSettings({ ...settings, orders: e.target.checked })} className="size-5 shrink-0 accent-primary" />
              <span>
                <span className="block">{t('alerts.orders')}</span>
                <span className="block text-caption font-normal text-text-2">{t('alerts.ordersHint')}</span>
              </span>
            </label>
            {canNearby && (
              <label className={tick}>
                <input
                  type="checkbox"
                  checked={nearby}
                  onChange={(e) => setSettings({ ...settings, donations: e.target.checked && ngo, sales: e.target.checked && !ngo })}
                  className="size-5 shrink-0 accent-primary"
                />
                <span>
                  <span className="block">{t('alerts.nearby')}</span>
                  <span className="block text-caption font-normal text-text-2">{t('alerts.nearbyHint')}</span>
                </span>
              </label>
            )}
            {canNearby && nearby && (
              <div className="grid gap-4 border-l-2 border-border pl-4">
                <fieldset className="min-w-0">
                  <legend className="mb-2 font-semibold">{t('alerts.distance')}</legend>
                  <div className="grid grid-cols-5 gap-2">
                    {RADII.map((km) => (
                      <button
                        key={km}
                        type="button"
                        aria-pressed={settings.radiusKm === km}
                        aria-label={t('discover.km', { km })}
                        onClick={() => setSettings({ ...settings, radiusKm: km })}
                        className={step(settings.radiusKm === km)}
                      >
                        {km}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="grid min-w-0">
                  <legend className="mb-1 font-semibold">{t('alerts.what')}</legend>
                  {ngo && (
                    <label className={tick}>
                      <input type="checkbox" checked={settings.donations} onChange={(e) => setSettings({ ...settings, donations: e.target.checked })} className="size-5 accent-primary" />
                      {t('alerts.donations')}
                    </label>
                  )}
                  {ngo && (
                    <label className={tick}>
                      <input type="checkbox" checked={settings.sales} onChange={(e) => setSettings({ ...settings, sales: e.target.checked })} className="size-5 accent-primary" />
                      {t('alerts.sales')}
                    </label>
                  )}
                  {!ngo && <p className="text-text-2">{t('alerts.salesOnly')}</p>}
                  <label className={tick}>
                    <input type="checkbox" checked={settings.vegOnly} onChange={(e) => setSettings({ ...settings, vegOnly: e.target.checked })} className="size-5 accent-primary" />
                    {t('alerts.vegOnly')}
                  </label>
                </fieldset>
              </div>
            )}
            {nothingChosen && <p className="text-caption font-semibold text-danger">{t('alerts.chooseOne')}</p>}

            {on && changed && !nothingChosen && <p className="text-caption font-semibold text-text-2">{t('alerts.unsaved')}</p>}
            {message && <FormAlert tone={message.tone}>{message.text}</FormAlert>}
            <button type="button" disabled={busy || nothingChosen || (on && !changed)} onClick={() => void save()} className={buttonClass.primary}>
              {busy ? t('auth.busy') : on ? t('alerts.save') : renew ? t('alerts.turnOnAgain') : t('alerts.turnOn')}
            </button>
            {on && (
              <div className="grid gap-3 sm:grid-cols-2">
                <button type="button" disabled={busy} onClick={() => void test()} className={buttonClass.secondary}>
                  {t('alerts.test')}
                </button>
                <button type="button" disabled={busy} onClick={() => void turnOff()} className={buttonClass.secondary}>
                  {t('alerts.turnOff')}
                </button>
              </div>
            )}
            {ENV.DEMO_MODE && <p className="text-caption text-text-2">{t('alerts.testMode')}</p>}
          </>
        )}
        {!(alerts?.status === 'off' || on) && message && <FormAlert tone={message.tone}>{message.text}</FormAlert>}
        {load.state === 'ready' && alerts?.status !== 'serverOff' && <Help />}
      </div>
    </section>
  );
}

/** "Not getting notifications?": the settings outside our app that silence them, per device. */
function Help() {
  const { t } = useTranslation();
  return (
    <details className="rounded-control border border-border p-3">
      <summary className="min-h-touch cursor-pointer content-center font-semibold">{t('alerts.help.title')}</summary>
      <ul className="mt-2 grid list-disc gap-2 pl-5 text-text-2">
        {(['android', 'iphone', 'windows', 'mac', 'brave', 'quiet'] as const).map((k) => (
          <li key={k}>{t(`alerts.help.${k}`)}</li>
        ))}
      </ul>
    </details>
  );
}
