import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { inIndia, mapsViewUrl, parseLocation, preciseLocation, ROUGH_METRES } from '../lib/location';
import { storage } from '../lib/storage';
import type { LatLng } from '../utils/geo';
import { Field, FormAlert } from './Field';
import { MapPinIcon } from './icons';
import { buttonClass } from './ui';

export type Pickup = { point: LatLng; source: 'device' | 'link' | 'saved'; accuracyM?: number };

const LAST_PICKUP = 'annapurna.lastPickup';

/** The point used for the last post on this device, if it is a sensible one. */
export function savedPickup(): Pickup | null {
  try {
    const p = JSON.parse(storage.get(LAST_PICKUP) ?? 'null') as LatLng | null;
    return p && typeof p.lat === 'number' && typeof p.lng === 'number' && inIndia(p) ? { point: { lat: p.lat, lng: p.lng }, source: 'saved' } : null;
  } catch {
    return null;
  }
}

export function rememberPickup(p: LatLng) {
  storage.set(LAST_PICKUP, JSON.stringify({ lat: p.lat, lng: p.lng }));
}

/**
 * Where the food is picked up: the exact point buyers and NGOs get directions
 * to. Set from the phone (precise, fresh, with its accuracy shown) or from a
 * pasted Google Maps link or coordinates. Never guessed.
 */
export function PickupPoint({
  value,
  onChange,
  error,
  id = 'post-location',
  label,
  hint,
}: {
  value: Pickup | null;
  onChange: (p: Pickup | null) => void;
  error?: string;
  /** Where a form scrolls to when the point is missing. */
  id?: string;
  label?: string;
  hint?: string;
}) {
  const { t } = useTranslation();
  const [finding, setFinding] = useState(false);
  const [link, setLink] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const useCurrent = async () => {
    setFinding(true);
    setProblem(null);
    try {
      const { point, accuracyM } = await preciseLocation();
      if (!inIndia(point)) setProblem(t('post.pickup.outside'));
      else onChange({ point, accuracyM, source: 'device' });
    } catch (err) {
      setProblem(t(err instanceof Error && err.message === 'denied' ? 'post.pickup.denied' : 'post.pickup.unavailable'));
    } finally {
      setFinding(false);
    }
  };

  const useLink = () => {
    const parsed = parseLocation(link);
    if (parsed === 'short-link') return setProblem(t('post.pickup.shortLink'));
    if (!parsed) return setProblem(t('post.pickup.notFound'));
    if (!inIndia(parsed)) return setProblem(t('post.pickup.outside'));
    setProblem(null);
    onChange({ point: parsed, source: 'link' });
  };

  const rough = value?.source === 'device' && (value.accuracyM ?? 0) > ROUGH_METRES;

  return (
    <div id={id} tabIndex={-1} className="grid gap-3 rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
      <div>
        <p className="font-semibold">{label ?? t('post.pickup.label')}</p>
        <p className="text-caption text-text-2">{hint ?? t('post.pickup.hint')}</p>
      </div>
      {value ? (
        <div className="grid gap-2 rounded-control border-2 border-primary bg-primary-soft p-3 text-primary-ink">
          <p className="flex items-start gap-2 font-semibold">
            <MapPinIcon className="mt-0.5 size-5 shrink-0" />
            <span>
              {value.source === 'device'
                ? t('post.pickup.fromDevice', { metres: value.accuracyM })
                : value.source === 'link'
                  ? t('post.pickup.fromLink')
                  : t('post.pickup.fromSaved')}
            </span>
          </p>
          {rough && <p className="text-caption font-semibold">{t('post.pickup.rough', { metres: value.accuracyM })}</p>}
          <div className="flex flex-wrap gap-2">
            <a href={mapsViewUrl(value.point)} target="_blank" rel="noopener noreferrer" className={buttonClass.secondary}>
              {t('post.pickup.check')}
            </a>
            <button type="button" onClick={() => onChange(null)} className={buttonClass.secondary}>
              {t('post.pickup.change')}
            </button>
          </div>
        </div>
      ) : (
        <>
          <button type="button" disabled={finding} onClick={() => void useCurrent()} className={buttonClass.primary}>
            <MapPinIcon className="size-5" />
            {finding ? t('post.pickup.finding') : t('post.pickup.useCurrent')}
          </button>
          <Field id={`${id}-link`} label={t('post.pickup.pasteLabel')} hint={t('post.pickup.pasteHint')} value={link} onChange={(e) => setLink(e.target.value)} maxLength={2000} />
          <button type="button" disabled={!link.trim()} onClick={useLink} className={buttonClass.secondary}>
            {t('post.pickup.useLink')}
          </button>
        </>
      )}
      {problem && <FormAlert>{problem}</FormAlert>}
      {error && !value && (
        <p role="alert" className="text-caption font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
