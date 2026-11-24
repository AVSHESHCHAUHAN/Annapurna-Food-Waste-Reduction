import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { rupees } from '../lib/fees';
import { SUPPORT_AMOUNTS, type SupportAmount } from '../lib/support';
import { HeartIcon } from './icons';
import { buttonClass } from './ui';

/**
 * Shown once when a pickup is done: thanks, and a small, optional ask to
 * support Annapurna. Honest about where money goes: to the team that runs
 * the platform (the support page says so), not "a meal per rupee".
 * A native <dialog>: focus stays inside, Esc closes it. The buttons call
 * onClose at once (the parent then removes the dialog); Esc arrives as the
 * dialog's own close event.
 */
export function ThanksDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const ref = useRef<HTMLDialogElement>(null);
  const [amount, setAmount] = useState<SupportAmount>(50);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="thanks-title"
      onClose={onClose}
      className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-card border border-border bg-card p-0 text-text shadow-xl backdrop:bg-scrim/70"
    >
      <div className="grid gap-4 p-6">
        <span aria-hidden="true" className="inline-flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary-ink">
          <HeartIcon className="size-6" />
        </span>
        <div>
          <h2 id="thanks-title" className="text-h2 font-extrabold">
            {t('thanks.title')}
          </h2>
          <p className="mt-1 text-text-2">{t('thanks.body')}</p>
        </div>
        <p className="font-semibold">{t('thanks.ask')}</p>
        <fieldset>
          <legend className="sr-only">{t('thanks.amountLabel')}</legend>
          <div className="grid grid-cols-3 gap-2">
            {SUPPORT_AMOUNTS.map((a) => (
              <label
                key={a}
                className="flex min-h-touch cursor-pointer items-center justify-center rounded-control border-2 border-border bg-card font-bold has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:text-primary-ink has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary"
              >
                <input type="radio" name="support-amount" value={a} checked={amount === a} onChange={() => setAmount(a)} className="sr-only" />
                {rupees(a)}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-2">
          <button
            type="button"
            className={buttonClass.primary}
            onClick={() => {
              onClose(); // remembered now, not when the close event comes
              navigate(`/support?amount=${amount}`);
            }}
          >
            {t('thanks.give', { amount: rupees(amount) })}
          </button>
          <button type="button" className={buttonClass.secondary} onClick={onClose}>
            {t('thanks.later')}
          </button>
        </div>
      </div>
    </dialog>
  );
}
