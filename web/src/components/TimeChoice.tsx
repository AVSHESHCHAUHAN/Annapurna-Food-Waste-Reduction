import { useState } from 'react';
import { useTranslation } from 'react-i18next';

export type QuickTime = { key: string; label: string; at: number };

const STEP_MIN = 5;
/** To the nearest 5 minutes: times people say out loud, and the custom picker can show them. */
export const roundTime = (ms: number, direction: 'down' | 'up' = 'up') => {
  const step = STEP_MIN * 60_000;
  return direction === 'up' ? Math.ceil(ms / step) * step : Math.floor(ms / step) * step;
};

/** Local midnight of the day `offset` days from `now`'s day. */
const dayStart = (now: number, offset: number) => {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d.getTime();
};

/** Parts of a time on the 12-hour clock, and back. */
export function toParts(ms: number, now: number): { day: number; hour: number; minute: number; pm: boolean } {
  const d = new Date(ms);
  const day = Math.round((dayStart(ms, 0) - dayStart(now, 0)) / 86_400_000);
  const h = d.getHours();
  return { day, hour: h % 12 === 0 ? 12 : h % 12, minute: d.getMinutes() - (d.getMinutes() % STEP_MIN), pm: h >= 12 };
}
export function fromParts(p: { day: number; hour: number; minute: number; pm: boolean }, now: number): number {
  const h24 = (p.hour % 12) + (p.pm ? 12 : 0);
  const d = new Date(dayStart(now, p.day));
  d.setHours(h24, p.minute, 0, 0);
  return d.getTime();
}

/** "Today, 7:30 pm" / "आज, शाम 7:30": the 12-hour clock with the day in words. */
export function useClock() {
  const { t, i18n } = useTranslation();
  return (ms: number, now = Date.now()) => {
    const day = toParts(ms, now).day;
    const time = new Intl.DateTimeFormat(i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ms));
    const word = day === 0 ? t('time.today') : day === 1 ? t('time.tomorrow') : day === -1 ? t('time.yesterday') : null;
    return word ? `${word}, ${time}` : new Intl.DateTimeFormat(i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ms));
  };
}

/**
 * Pick a time with one tap ("In 2 hours", "Tonight 11 pm"), or set any time
 * on a 12-hour clock (day, hour, minutes, AM/PM). No 24-hour typing.
 */
export function TimeChoice({
  id,
  label,
  hint,
  value,
  onChange,
  quick,
  days,
  now,
  error,
}: {
  id: string;
  label: string;
  hint?: string;
  value: number;
  onChange: (ms: number) => void;
  quick: QuickTime[];
  /** Which days the custom picker offers, relative to today: [-1, 0] or [0, 1]. */
  days: number[];
  now: number;
  error?: string;
}) {
  const { t } = useTranslation();
  const clock = useClock();
  const chosen = quick.find((q) => q.at === value);
  const [custom, setCustom] = useState(!chosen);
  const parts = toParts(value, now);
  const set = (patch: Partial<typeof parts>) => onChange(fromParts({ ...parts, ...patch }, now));
  const chip =
    'min-h-touch rounded-full border-2 px-4 text-caption font-bold transition aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary-ink border-border bg-card';
  const select =
    'min-h-touch rounded-control border border-border-strong bg-card px-2 text-text focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
  const dayWord = (d: number) => (d === 0 ? t('time.today') : d === 1 ? t('time.tomorrow') : t('time.yesterday'));

  return (
    <fieldset id={id} tabIndex={-1} aria-describedby={error ? `${id}-error` : undefined} className="grid gap-2 rounded-control focus-visible:outline-2 focus-visible:outline-primary">
      <legend className="font-semibold">{label}</legend>
      {hint && <p className="-mt-1 text-caption text-text-2">{hint}</p>}
      <div className="flex flex-wrap gap-2">
        {quick.map((q) => (
          <button
            key={q.key}
            type="button"
            aria-pressed={!custom && q.at === value}
            onClick={() => {
              setCustom(false);
              onChange(q.at);
            }}
            className={chip}
          >
            {q.label}
          </button>
        ))}
        <button type="button" aria-pressed={custom} onClick={() => setCustom(true)} className={chip}>
          {t('time.other')}
        </button>
      </div>
      {custom && (
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label={t('time.day')} value={parts.day} onChange={(e) => set({ day: Number(e.target.value) })} className={select}>
            {[...new Set([...days, parts.day])].sort((a, b) => a - b).map((d) => (
              <option key={d} value={d}>
                {dayWord(d)}
              </option>
            ))}
          </select>
          <select aria-label={t('time.hour')} value={parts.hour} onChange={(e) => set({ hour: Number(e.target.value) })} className={select}>
            {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
          <span aria-hidden="true" className="font-bold">
            :
          </span>
          <select aria-label={t('time.minute')} value={parts.minute} onChange={(e) => set({ minute: Number(e.target.value) })} className={select}>
            {Array.from({ length: 60 / STEP_MIN }, (_, i) => i * STEP_MIN).map((m) => (
              <option key={m} value={m}>
                {String(m).padStart(2, '0')}
              </option>
            ))}
          </select>
          <select aria-label={t('time.ampm')} value={parts.pm ? 'pm' : 'am'} onChange={(e) => set({ pm: e.target.value === 'pm' })} className={select}>
            <option value="am">{t('time.am')}</option>
            <option value="pm">{t('time.pm')}</option>
          </select>
        </div>
      )}
      <p className="text-caption font-semibold" aria-live="polite">
        {t('time.chosen', { time: clock(value, now) })}
      </p>
      {error && (
        <p id={`${id}-error`} className="text-caption font-semibold text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}
