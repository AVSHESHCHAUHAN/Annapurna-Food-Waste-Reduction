import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { Field, FormAlert } from '../../components/Field';
import { Page } from '../../components/Page';
import { PickupPoint, type Pickup } from '../../components/PickupPoint';
import { buttonClass } from '../../components/ui';
import {
  BUSINESS_FEATURES,
  BUSINESS_TYPES,
  CUISINES,
  isGstin,
  PAYMENT_OPTIONS,
  WEEKDAYS,
  type BusinessFeature,
  type BusinessType,
  type Cuisine,
  type DayHours,
  type Hours,
  type PaymentOption,
  type Weekday,
} from '../../lib/business';
import { businessApi, type BusinessProfile } from '../../services/api/business';
import { AuthError } from '../../services/api/types';

type Draft = {
  name: string;
  type: BusinessType;
  cuisines: Cuisine[];
  features: BusinessFeature[];
  address: string;
  landmark: string;
  area: string;
  city: string;
  state: string;
  pin: string;
  point: Pickup | null;
  hours: Record<Weekday, { closed: boolean; open: string; close: string }>;
  holidays: string;
  phone: string;
  whatsapp: string;
  gstin: string;
  payments: PaymentOption[];
  zomatoUrl: string;
  swiggyUrl: string;
};

type FieldKey = 'name' | 'address' | 'area' | 'city' | 'state' | 'pin' | 'location' | 'hours' | 'phone' | 'whatsapp' | 'gstin' | 'payments' | 'zomatoUrl' | 'swiggyUrl';
type Errors = Partial<Record<FieldKey, string>>;

const MOBILE = /^(\+91|0)?[6-9][0-9]{9}$/;
const digits = (s: string) => s.replace(/[\s()-]/g, '');

function toDraft(p: BusinessProfile | null, fallbackName: string, fallbackPhone: string): Draft {
  const day = (h: DayHours | undefined) => (h && !h.closed ? { closed: false, open: h.open, close: h.close } : { closed: !!h, open: '10:00', close: '22:00' });
  return {
    name: p?.name ?? fallbackName,
    type: p?.type ?? 'restaurant',
    cuisines: p?.cuisines ?? [],
    features: p?.features ?? [],
    address: p?.address ?? '',
    landmark: p?.landmark ?? '',
    area: p?.area ?? '',
    city: p?.city ?? '',
    state: p?.state ?? '',
    pin: p?.pin ?? '',
    point: p ? { point: p.location, source: 'saved' } : null,
    hours: Object.fromEntries(WEEKDAYS.map((d) => [d, day(p?.hours[d])])) as Draft['hours'],
    holidays: p?.holidays ?? '',
    phone: p?.phone ?? fallbackPhone,
    whatsapp: p?.whatsapp ?? '',
    gstin: p?.gstin ?? '',
    payments: p?.payments ?? ['upi', 'cash'],
    zomatoUrl: p?.zomatoUrl ?? '',
    swiggyUrl: p?.swiggyUrl ?? '',
  };
}

/** The same checks the server makes, so most mistakes show before sending. */
function check(d: Draft): Partial<Record<FieldKey, string>> {
  const e: Partial<Record<FieldKey, string>> = {};
  if (d.name.trim().length < 2) e.name = 'name';
  if (d.address.trim().length < 5) e.address = 'address';
  if (d.area.trim().length < 2) e.area = 'area';
  if (d.city.trim().length < 2) e.city = 'city';
  if (d.state.trim().length < 2) e.state = 'state';
  if (!/^[1-9][0-9]{5}$/.test(d.pin.trim())) e.pin = 'pin_invalid';
  if (!d.point) e.location = 'location';
  const days = WEEKDAYS.map((w) => d.hours[w]);
  if (days.every((h) => h.closed)) e.hours = 'hours_none_open';
  else if (days.some((h) => !h.closed && (!h.open || !h.close || h.open === h.close))) e.hours = 'hours_invalid';
  if (!MOBILE.test(digits(d.phone))) e.phone = 'phone_invalid';
  if (d.whatsapp.trim() && !MOBILE.test(digits(d.whatsapp))) e.whatsapp = 'whatsapp_invalid';
  if (d.gstin.trim() && !isGstin(d.gstin)) e.gstin = 'gstin_invalid';
  if (!d.payments.length) e.payments = 'payments_missing';
  if (d.zomatoUrl.trim() && !/^https:\/\/(www\.)?zomato\.com\//.test(d.zomatoUrl.trim())) e.zomatoUrl = 'link_invalid';
  if (d.swiggyUrl.trim() && !/^https:\/\/(www\.)?swiggy\.com\//.test(d.swiggyUrl.trim())) e.swiggyUrl = 'link_invalid';
  return e;
}

const ERROR_CODES = [
  'name',
  'address',
  'area',
  'city',
  'state',
  'pin_invalid',
  'location',
  'hours_invalid',
  'hours_none_open',
  'phone_invalid',
  'whatsapp_invalid',
  'gstin_invalid',
  'payments_missing',
  'link_invalid',
] as const;
type ErrorCode = (typeof ERROR_CODES)[number];

const ORDER: FieldKey[] = ['name', 'address', 'area', 'city', 'state', 'pin', 'location', 'hours', 'phone', 'whatsapp', 'gstin', 'payments', 'zomatoUrl', 'swiggyUrl'];
const anchor = (k: FieldKey) => (k === 'location' ? 'business-location' : k === 'hours' ? 'business-hours' : k === 'payments' ? 'business-payments' : `business-${k}`);

/**
 * A business describes itself: who it is, where, when it is open, how to
 * reach it, its licences. Public parts appear on its page; the address and
 * numbers only reach someone with a reservation; GSTIN only admins.
 */
export function BusinessProfilePage() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const [load, setLoad] = useState<'loading' | 'failed' | 'ready'>('loading');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (status !== 'signedIn' || user?.accountType !== 'business') return;
    let alive = true;
    setLoad('loading');
    businessApi
      .own()
      .then((p) => {
        if (!alive) return;
        setDraft(toDraft(p, user.businessName ?? '', user.phone ?? ''));
        setLoad('ready');
      })
      .catch(() => alive && setLoad('failed'));
    return () => {
      alive = false;
    };
  }, [status, user, attempt]);

  if (status === 'signedOut') return <Navigate to="/login" replace />;
  if (status === 'signedIn' && user?.accountType !== 'business') return <Navigate to="/account" replace />;

  const errorText = (key: FieldKey) => {
    const code = errors[key];
    if (!code) return undefined;
    return t(ERROR_CODES.includes(code as ErrorCode) ? `business.errors.${code as ErrorCode}` : 'business.errors.generic');
  };
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
    setSaved(false);
    setErrors((e) => {
      const next = { ...e };
      delete next[key as FieldKey];
      return next;
    });
  };
  const toggle = <T extends string>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    setProblem(null);
    const found = check(draft);
    setErrors(found);
    const first = ORDER.find((k) => found[k]);
    if (first) {
      document.getElementById(anchor(first))?.focus();
      return;
    }
    setBusy(true);
    try {
      const hours = Object.fromEntries(
        WEEKDAYS.map((d) => [
          d,
          draft.hours[d].closed
            ? { closed: true }
            : {
                closed: false,
                open: draft.hours[d].open,
                close: draft.hours[d].close,
              },
        ]),
      ) as Hours;
      await businessApi.save({
        name: draft.name.trim(),
        type: draft.type,
        cuisines: draft.cuisines,
        features: draft.features,
        address: draft.address.trim(),
        ...(draft.landmark.trim() ? { landmark: draft.landmark.trim() } : {}),
        area: draft.area.trim(),
        city: draft.city.trim(),
        state: draft.state.trim(),
        pin: draft.pin.trim(),
        location: (draft.point as Pickup).point,
        hours,
        ...(draft.holidays.trim() ? { holidays: draft.holidays.trim() } : {}),
        phone: draft.phone.trim(),
        ...(draft.whatsapp.trim() ? { whatsapp: draft.whatsapp.trim() } : {}),
        ...(draft.gstin.trim() ? { gstin: draft.gstin.trim().toUpperCase() } : {}),
        payments: draft.payments,
        ...(draft.zomatoUrl.trim() ? { zomatoUrl: draft.zomatoUrl.trim() } : {}),
        ...(draft.swiggyUrl.trim() ? { swiggyUrl: draft.swiggyUrl.trim() } : {}),
      });
      setSaved(true);
    } catch (err) {
      // The server names the field: show it there.
      if (err instanceof AuthError && err.field) {
        const key = (err.field.startsWith('hours') ? 'hours' : err.field) as FieldKey;
        setErrors({ [key]: err.serverCode ?? 'generic' });
        document.getElementById(anchor(key))?.focus();
      } else setProblem(t(err instanceof AuthError && err.code === 'network' ? 'auth.errors.network' : 'business.errors.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page width="medium" title={t('business.profile.title')} subtitle={t('business.profile.subtitle')}>
      {load === 'loading' && (
        <p role="status" className="text-text-2">
          {t('business.profile.loading')}
        </p>
      )}
      {load === 'failed' && (
        <div className="grid gap-3">
          <FormAlert>{t('business.profile.loadFailed')}</FormAlert>
          <button type="button" className={buttonClass.secondary} onClick={() => setAttempt((n) => n + 1)}>
            {t('admin.retry')}
          </button>
        </div>
      )}
      {load === 'ready' && draft && (
        <form noValidate onSubmit={(e) => void submit(e)} className="grid gap-5">
          <Section id="biz-about" title={t('business.sections.about')} hint={t('business.sections.aboutHint')}>
            <Field
              id="business-name"
              label={t('business.fields.name')}
              value={draft.name}
              onChange={(e) => set('name', e.target.value)}
              error={errorText('name')}
              maxLength={120}
              autoComplete="organization"
            />
            <div className="grid gap-1">
              <label htmlFor="business-type" className="font-semibold">
                {t('business.fields.type')}
              </label>
              <select id="business-type" value={draft.type} onChange={(e) => set('type', e.target.value as BusinessType)} className={selectClass}>
                {BUSINESS_TYPES.map((b) => (
                  <option key={b} value={b}>
                    {t(`business.types.${b}`)}
                  </option>
                ))}
              </select>
            </div>
            <Chips
              legend={t('business.fields.cuisines')}
              options={CUISINES}
              chosen={draft.cuisines}
              label={(c) => t(`business.cuisines.${c}`)}
              onToggle={(c) => set('cuisines', toggle(draft.cuisines, c))}
            />
            <Chips
              legend={t('business.fields.features')}
              options={BUSINESS_FEATURES}
              chosen={draft.features}
              label={(f) => t(`business.features.${f}`)}
              onToggle={(f) => set('features', toggle(draft.features, f))}
            />
          </Section>

          <Section id="biz-where" title={t('business.sections.where')} hint={t('business.sections.whereHint')}>
            <Field
              id="business-address"
              label={t('business.fields.address')}
              value={draft.address}
              onChange={(e) => set('address', e.target.value)}
              error={errorText('address')}
              maxLength={300}
              autoComplete="street-address"
            />
            <Field
              id="business-landmark"
              label={t('business.fields.landmark')}
              hint={t('business.optional')}
              value={draft.landmark}
              onChange={(e) => set('landmark', e.target.value)}
              maxLength={120}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="business-area"
                label={t('business.fields.area')}
                value={draft.area}
                onChange={(e) => set('area', e.target.value)}
                error={errorText('area')}
                maxLength={80}
              />
              <Field
                id="business-city"
                label={t('business.fields.city')}
                value={draft.city}
                onChange={(e) => set('city', e.target.value)}
                error={errorText('city')}
                maxLength={60}
                autoComplete="address-level2"
              />
              <Field
                id="business-state"
                label={t('business.fields.state')}
                value={draft.state}
                onChange={(e) => set('state', e.target.value)}
                error={errorText('state')}
                maxLength={60}
                autoComplete="address-level1"
              />
              <Field
                id="business-pin"
                label={t('business.fields.pin')}
                inputMode="numeric"
                value={draft.pin}
                onChange={(e) => set('pin', e.target.value.replace(/\D/g, '').slice(0, 6))}
                error={errorText('pin')}
                autoComplete="postal-code"
              />
            </div>
            <PickupPoint
              id="business-location"
              label={t('business.fields.location')}
              hint={t('business.fields.locationHint')}
              value={draft.point}
              onChange={(p) => set('point', p)}
              error={errorText('location')}
            />
          </Section>

          <Section id="biz-when" title={t('business.sections.when')} hint={t('business.sections.whenHint')}>
            <div id="business-hours" tabIndex={-1} className="grid gap-2 rounded-control focus-visible:outline-2 focus-visible:outline-primary">
              {WEEKDAYS.map((d) => {
                const h = draft.hours[d];
                return (
                  <div key={d} className="grid grid-cols-[4.5rem_1fr] items-center gap-x-3 gap-y-2 sm:grid-cols-[6rem_auto_1fr]">
                    <span className="font-semibold">{t(`business.days.${d}`)}</span>
                    <label className="flex min-h-touch cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={!h.closed}
                        onChange={(e) =>
                          set('hours', {
                            ...draft.hours,
                            [d]: { ...h, closed: !e.target.checked },
                          })
                        }
                        className="size-5 accent-primary"
                      />
                      {h.closed ? t('business.closed') : t('business.open')}
                    </label>
                    {!h.closed && (
                      <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
                        <input
                          type="time"
                          aria-label={t('business.opensAt', {
                            day: t(`business.days.${d}`),
                          })}
                          value={h.open}
                          onChange={(e) =>
                            set('hours', {
                              ...draft.hours,
                              [d]: { ...h, open: e.target.value },
                            })
                          }
                          className={timeClass}
                        />
                        <span aria-hidden="true" className="text-text-2">
                          –
                        </span>
                        <input
                          type="time"
                          aria-label={t('business.closesAt', {
                            day: t(`business.days.${d}`),
                          })}
                          value={h.close}
                          onChange={(e) =>
                            set('hours', {
                              ...draft.hours,
                              [d]: { ...h, close: e.target.value },
                            })
                          }
                          className={timeClass}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => set('hours', Object.fromEntries(WEEKDAYS.map((d) => [d, { ...draft.hours.mon }])) as Draft['hours'])}
                className={`${buttonClass.secondary} justify-self-start`}
              >
                {t('business.copyMonday')}
              </button>
              {errors.hours && <p className="text-caption font-semibold text-danger">{errorText('hours')}</p>}
              <p className="text-caption text-text-2">{t('business.overnightHint')}</p>
            </div>
            <Field
              id="business-holidays"
              label={t('business.fields.holidays')}
              hint={t('business.fields.holidaysHint')}
              value={draft.holidays}
              onChange={(e) => set('holidays', e.target.value)}
              maxLength={200}
            />
          </Section>

          <Section id="biz-contact" title={t('business.sections.contact')} hint={t('business.sections.contactHint')}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="business-phone"
                label={t('business.fields.phone')}
                inputMode="tel"
                value={draft.phone}
                onChange={(e) => set('phone', e.target.value)}
                error={errorText('phone')}
                maxLength={20}
                autoComplete="tel"
              />
              <Field
                id="business-whatsapp"
                label={t('business.fields.whatsapp')}
                hint={t('business.optional')}
                inputMode="tel"
                value={draft.whatsapp}
                onChange={(e) => set('whatsapp', e.target.value)}
                error={errorText('whatsapp')}
                maxLength={20}
              />
            </div>
          </Section>

          <Section id="biz-papers" title={t('business.sections.papers')} hint={t('business.sections.papersHint')}>
            <Field
              id="business-gstin"
              label={t('business.fields.gstin')}
              hint={t('business.fields.gstinHint')}
              value={draft.gstin}
              onChange={(e) => set('gstin', e.target.value.toUpperCase().slice(0, 15))}
              error={errorText('gstin')}
              autoCapitalize="characters"
            />
            <div id="business-payments" tabIndex={-1} className="rounded-control focus-visible:outline-2 focus-visible:outline-primary">
              <Chips
                legend={t('business.fields.payments')}
                options={PAYMENT_OPTIONS}
                chosen={draft.payments}
                label={(p) => t(`business.payments.${p}`)}
                onToggle={(p) => set('payments', toggle(draft.payments, p))}
              />
              {errors.payments && <p className="mt-1 text-caption font-semibold text-danger">{errorText('payments')}</p>}
            </div>
            <Field
              id="business-zomatoUrl"
              label={t('business.fields.zomato')}
              hint={t('business.fields.linkHint')}
              inputMode="url"
              value={draft.zomatoUrl}
              onChange={(e) => set('zomatoUrl', e.target.value)}
              error={errorText('zomatoUrl')}
              maxLength={300}
            />
            <Field
              id="business-swiggyUrl"
              label={t('business.fields.swiggy')}
              hint={t('business.fields.linkHint')}
              inputMode="url"
              value={draft.swiggyUrl}
              onChange={(e) => set('swiggyUrl', e.target.value)}
              error={errorText('swiggyUrl')}
              maxLength={300}
            />
          </Section>

          {problem && <FormAlert>{problem}</FormAlert>}
          {saved && (
            <div className="grid gap-3 rounded-card bg-primary-soft p-4 text-primary-ink" role="status">
              <p className="font-bold">{t('business.profile.saved')}</p>
              <div className="flex flex-wrap gap-2">
                {user && (
                  <Link to={`/b/${user.id}`} className={buttonClass.secondary}>
                    {t('business.profile.viewPage')}
                  </Link>
                )}
                {user?.verificationStatus !== 'verified' && user?.verificationStatus !== 'pending' && (
                  <Link to="/get-verified" className={buttonClass.primary}>
                    {t('auth.account.getVerified')}
                  </Link>
                )}
              </div>
            </div>
          )}
          <button type="submit" disabled={busy} className={buttonClass.primary}>
            {busy ? t('auth.busy') : t('business.profile.save')}
          </button>
        </form>
      )}
    </Page>
  );
}

const selectClass =
  'min-h-touch w-full rounded-control border border-border-strong bg-card px-3 text-text focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
const timeClass =
  'min-h-touch min-w-0 flex-1 rounded-control border border-border-strong bg-card px-3 text-text focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:max-w-40';

function Section({ id, title, hint, children }: { id: string; title: string; hint: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-4 card p-4 sm:p-6">
      <div>
        <h2 id={id} className="text-title font-bold">
          {title}
        </h2>
        <p className="text-caption text-text-2">{hint}</p>
      </div>
      {children}
    </section>
  );
}

/** Pick any number: tappable pills, each a real checkbox. */
function Chips<T extends string>({
  legend,
  options,
  chosen,
  label,
  onToggle,
}: {
  legend: string;
  options: readonly T[];
  chosen: T[];
  label: (v: T) => string;
  onToggle: (v: T) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-border bg-card px-4 text-caption font-bold text-text transition-colors has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:text-primary-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary"
          >
            <input type="checkbox" checked={chosen.includes(o)} onChange={() => onToggle(o)} className="sr-only" />
            {label(o)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
