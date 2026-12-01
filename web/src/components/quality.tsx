import { useTranslation } from 'react-i18next';
import type { PublicReview, Rating } from '../lib/quality';

/** Five stars, filled to `value` (whole stars), read out as "4 out of 5". */
export function Stars({ value, size = 'text-title' }: { value: number; size?: string }) {
  const { t } = useTranslation();
  const filled = Math.round(value);
  return (
    <span role="img" aria-label={t('quality.starsLabel', { count: filled })} className={`inline-flex ${size} leading-none tracking-tight`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} aria-hidden="true" className={n <= filled ? 'text-warn' : 'text-border-strong'}>
          ★
        </span>
      ))}
    </span>
  );
}

/** "★ 4.3 · 12 ratings", or nothing at all before the first rating. */
export function RatingLine({ rating }: { rating?: Rating }) {
  const { t } = useTranslation();
  if (!rating || rating.count === 0) return null;
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold">
      <Stars value={rating.average} size="text-body" />
      <span>{rating.average.toFixed(1)}</span>
      <span className="text-text-2">· {t('quality.ratings', { count: rating.count })}</span>
    </span>
  );
}

/** Pick 1–5 stars: a radio group, so it works with a keyboard and a screen reader. */
export function StarPicker({ value, onChange, name }: { value: number; onChange: (n: number) => void; name: string }) {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" aria-label={t('quality.rateLabel')} className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <label
          key={n}
          className="relative inline-flex size-12 cursor-pointer items-center justify-center rounded-control text-h1 leading-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary"
        >
          <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} className="sr-only" aria-label={t('quality.starsLabel', { count: n })} />
          <span aria-hidden="true" className={n <= value ? 'text-warn' : 'text-border-strong'}>
            ★
          </span>
        </label>
      ))}
    </div>
  );
}

export function ReviewList({ reviews }: { reviews: PublicReview[] }) {
  const { t, i18n } = useTranslation();
  const date = (iso: string) => new Intl.DateTimeFormat(i18n.resolvedLanguage === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short' }).format(new Date(iso));
  if (reviews.length === 0) return <p className="text-text-2">{t('quality.noReviews')}</p>;
  return (
    <ul className="grid gap-3">
      {reviews.map((r) => (
        <li key={`${r.at}-${r.by}`} className="grid gap-1 rounded-control bg-muted p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Stars value={r.stars} size="text-body" />
            <span className="text-caption font-semibold">{r.by}</span>
            <span className="text-caption text-text-2">{date(r.at)}</span>
          </div>
          {r.comment && <p className="break-words">{r.comment}</p>}
        </li>
      ))}
    </ul>
  );
}
