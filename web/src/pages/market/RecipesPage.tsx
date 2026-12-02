import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router';
import { useAuth } from '../../auth/context';
import { Field, FormAlert } from '../../components/Field';
import { Badge, Stepper } from '../../components/market';
import { Page } from '../../components/Page';
import { buttonClass } from '../../components/ui';
import { bySoonest, daysLeft, DIETS, indianToday, ITEM_KINDS, MAX_AMOUNT, MAX_ITEMS, MAX_NAME, MAX_SERVES, type Diet, type ItemKind } from '../../lib/recipes';
import { recipesApi, type RecipeAnswer, type RecipeItem, type RecipeStatus } from '../../services/api/recipes';
import { AuthError } from '../../services/api/types';

/** Quick picks: one tap adds a common leftover (names come from the translations). */
const QUICK: { key: string; kind: ItemKind }[] = [
  { key: 'rice', kind: 'leftover' },
  { key: 'roti', kind: 'leftover' },
  { key: 'dal', kind: 'leftover' },
  { key: 'bread', kind: 'grocery' },
  { key: 'tomato', kind: 'vegetable' },
  { key: 'potato', kind: 'vegetable' },
  { key: 'banana', kind: 'fruit' },
  { key: 'milk', kind: 'dairy' },
  { key: 'paneer', kind: 'dairy' },
  { key: 'curd', kind: 'dairy' },
];

/** The list is kept while this tab is open, so a refresh does not lose it (a convenience; it may be unavailable). */
const SAVED = 'annapurna.recipeItems';
function savedItems(): RecipeItem[] {
  try {
    const raw = sessionStorage.getItem(SAVED);
    const list = raw ? (JSON.parse(raw) as RecipeItem[]) : [];
    return Array.isArray(list) ? list.slice(0, MAX_ITEMS) : [];
  } catch {
    return [];
  }
}
function saveItems(items: RecipeItem[]) {
  try {
    sessionStorage.setItem(SAVED, JSON.stringify(items));
  } catch {
    // Private mode: the list simply is not kept.
  }
}

type Load = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; status: RecipeStatus };
type Problem = 'daily' | 'busyToday' | 'busy' | 'off' | 'failed' | 'network' | 'invalid';

/**
 * Recipe ideas from what is left in the kitchen: leftovers, vegetables,
 * fruit, dairy, groceries. The server asks Gemini or Claude; a daily limit applies.
 */
export function RecipesPage() {
  const { t, i18n } = useTranslation();
  const { status: auth } = useAuth();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [items, setItems] = useState<RecipeItem[]>(savedItems);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ItemKind>('leftover');
  const [amount, setAmount] = useState('');
  const [useBy, setUseBy] = useState('');
  const [nameError, setNameError] = useState<string | undefined>();
  const [diet, setDiet] = useState<Diet>('veg');
  const [serves, setServes] = useState(2);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [answer, setAnswer] = useState<RecipeAnswer | null>(null);
  const today = indianToday();

  useEffect(() => {
    if (auth !== 'signedIn') return;
    let alive = true;
    recipesApi
      .status()
      .then((status) => alive && setLoad({ state: 'ready', status }))
      .catch(() => alive && setLoad({ state: 'failed' }));
    return () => {
      alive = false;
    };
  }, [auth]);

  if (auth === 'signedOut') return <Navigate to="/login" replace />;

  const update = (next: RecipeItem[]) => {
    setItems(next);
    saveItems(next);
  };
  const full = items.length >= MAX_ITEMS;

  const add = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError(t('recipes.errors.name'));
      document.getElementById('recipe-name')?.focus();
      return;
    }
    if (full) return;
    update([...items, { name: trimmed, kind, ...(amount.trim() ? { amount: amount.trim() } : {}), ...(useBy ? { useBy } : {}) }]);
    setName('');
    setAmount('');
    setUseBy('');
    setNameError(undefined);
    document.getElementById('recipe-name')?.focus();
  };

  const quickAdd = (key: string, quickKind: ItemKind) => {
    const label = t(`recipes.quick.${key}` as 'recipes.quick.rice');
    if (full || items.some((i) => i.name === label)) return;
    update([...items, { name: label, kind: quickKind }]);
  };

  const remaining = load.state === 'ready' ? (answer?.remaining ?? load.status.remaining) : 0;

  const ask = async () => {
    setProblem(null);
    setBusy(true);
    try {
      const result = await recipesApi.ask({ items, diet, serves, language: i18n.language === 'hi' ? 'hi' : 'en' });
      setAnswer(result);
      requestAnimationFrame(() => document.getElementById('recipe-results')?.focus());
    } catch (err) {
      const code = err instanceof AuthError ? err.serverCode : undefined;
      setProblem(
        code === 'daily_limit'
          ? 'daily'
          : code === 'busy_today'
            ? 'busyToday'
            : code === 'recipes_busy'
              ? 'busy'
              : code === 'recipes_off'
                ? 'off'
                : err instanceof AuthError && err.code === 'network'
                  ? 'network'
                  : err instanceof AuthError && err.code === 'invalid'
                    ? 'invalid'
                    : 'failed',
      );
      if (code === 'daily_limit' && load.state === 'ready') setLoad({ state: 'ready', status: { ...load.status, remaining: 0 } });
    } finally {
      setBusy(false);
    }
  };

  const select = 'min-h-touch w-full rounded-control border border-border-strong bg-card px-3 text-text focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
  const segment =
    'relative flex min-h-touch cursor-pointer items-center justify-center rounded-card border-2 border-border bg-card px-3 py-2 text-center has-[:checked]:border-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary';

  return (
    <Page width="narrow" title={t('recipes.title')} subtitle={t('recipes.subtitle')}>
      {load.state === 'loading' && <p role="status">{t('discover.loading')}</p>}
      {load.state === 'failed' && <FormAlert>{t('recipes.loadFailed')}</FormAlert>}
      {load.state === 'ready' && !load.status.enabled && <FormAlert tone="info">{t('recipes.off')}</FormAlert>}

      {load.state === 'ready' && load.status.enabled && (
        <div className="grid gap-5">
          <Section id="recipe-list-title" title={t('recipes.listTitle')}>
            <form noValidate onSubmit={add} className="grid gap-3">
              <Field
                id="recipe-name"
                label={t('recipes.nameLabel')}
                hint={t('recipes.nameHint')}
                value={name}
                maxLength={MAX_NAME}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameError(undefined);
                }}
                error={nameError}
              />
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="grid gap-1">
                  <label htmlFor="recipe-kind" className="font-semibold">
                    {t('recipes.kindLabel')}
                  </label>
                  <select id="recipe-kind" value={kind} onChange={(e) => setKind(e.target.value as ItemKind)} className={select}>
                    {ITEM_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {t(`recipes.kinds.${k}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <Field id="recipe-amount" label={t('recipes.amountLabel')} placeholder={t('recipes.amountPlaceholder')} value={amount} maxLength={MAX_AMOUNT} onChange={(e) => setAmount(e.target.value)} />
                <Field id="recipe-useBy" type="date" label={t('recipes.useByLabel')} value={useBy} onChange={(e) => setUseBy(e.target.value)} />
              </div>
              <button type="submit" disabled={full} className={buttonClass.secondary}>
                {full ? t('recipes.full', { count: MAX_ITEMS }) : t('recipes.add')}
              </button>
            </form>

            <div>
              <p className="mb-2 text-caption font-semibold text-text-2">{t('recipes.quickTitle')}</p>
              <div className="flex flex-wrap gap-2">
                {QUICK.map(({ key, kind: k }) => (
                  <button key={key} type="button" disabled={full} onClick={() => quickAdd(key, k)} className="min-h-touch rounded-full border border-border-strong bg-card px-4 text-caption font-bold hover:bg-muted disabled:opacity-40">
                    + {t(`recipes.quick.${key}` as 'recipes.quick.rice')}
                  </button>
                ))}
              </div>
            </div>

            {items.length === 0 ? (
              <p className="rounded-control bg-muted p-3 text-text-2">{t('recipes.empty')}</p>
            ) : (
              <ul className="grid gap-2" aria-label={t('recipes.listTitle')}>
                {bySoonest(items).map((item) => {
                  const days = item.useBy ? daysLeft(item.useBy, today) : null;
                  return (
                    <li key={`${item.name}|${item.useBy ?? ''}|${item.kind}`} className="flex items-start gap-3 rounded-control border border-border bg-card p-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-bold break-words">{item.name}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <Badge tone="neutral">{t(`recipes.kinds.${item.kind}`)}</Badge>
                          {item.amount && <span className="text-caption text-text-2">{item.amount}</span>}
                          {days !== null &&
                            (days < 0 ? (
                              <Badge tone="urgent">{t('recipes.passed')}</Badge>
                            ) : days <= 1 ? (
                              <Badge tone="warn">{days === 0 ? t('recipes.useToday') : t('recipes.useTomorrow')}</Badge>
                            ) : (
                              <span className="text-caption text-text-2">{t('recipes.daysLeft', { count: days })}</span>
                            ))}
                        </div>
                        {days !== null && days < 0 && <p className="mt-1 text-caption font-semibold text-urgent">{t('recipes.passedNote')}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => update(items.filter((i) => i !== item))}
                        aria-label={t('recipes.remove', { name: item.name })}
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-control border border-border font-bold hover:bg-muted"
                      >
                        ✕
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>

          <Section id="recipe-prefs-title" title={t('recipes.prefsTitle')}>
            <fieldset>
              <legend className="mb-2 font-semibold">{t('recipes.dietLabel')}</legend>
              <div className="grid grid-cols-3 gap-2">
                {DIETS.map((d) => (
                  <label key={d} className={segment}>
                    <input type="radio" name="diet" checked={diet === d} onChange={() => setDiet(d)} className="sr-only" />
                    <span className="text-caption leading-tight font-bold">{t(`recipes.diets.${d}`)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-2">
              <span className="font-semibold">{t('recipes.servesLabel')}</span>
              <Stepper value={serves} min={1} max={MAX_SERVES} onChange={setServes} label={t('recipes.servesLabel')} />
            </div>
          </Section>

          {problem && <FormAlert>{t(`recipes.errors.${problem}`)}</FormAlert>}
          <div className="grid gap-2">
            <button type="button" disabled={busy || items.length === 0 || remaining === 0} onClick={() => void ask()} className={buttonClass.primary}>
              {busy ? t('recipes.busy') : t('recipes.ask')}
            </button>
            <p className="text-center text-caption text-text-2" aria-live="polite">
              {remaining === 0 ? t('recipes.noneLeft') : t('recipes.left', { count: remaining, limit: load.status.limit })}
            </p>
          </div>

          {answer && <Results answer={answer} items={items} />}
        </div>
      )}
    </Page>
  );
}

function Results({ answer, items }: { answer: RecipeAnswer; items: RecipeItem[] }) {
  const { t } = useTranslation();
  return (
    <section id="recipe-results" tabIndex={-1} aria-labelledby="recipe-results-title" className="grid gap-4 focus-visible:outline-none">
      <h2 id="recipe-results-title" className="text-h2 font-extrabold">
        {t('recipes.resultsTitle')}
      </h2>
      {answer.sample && <FormAlert tone="info">{t('recipes.sampleNote')}</FormAlert>}
      {answer.warnings.length > 0 && (
        <div role="note" className="rounded-card border-2 border-warn bg-warn-soft p-4 text-warn">
          <p className="font-bold">{t('recipes.warningsTitle')}</p>
          <ul className="mt-1 grid list-disc gap-1 pl-5 font-semibold">
            {answer.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      {answer.sample ? (
        <RecipeCard
          recipe={{
            title: t('recipes.sample.title'),
            minutes: 20,
            serves: 2,
            uses: items.slice(0, 3).map((i) => i.name),
            alsoNeeded: [t('recipes.sample.oil')],
            steps: [t('recipes.sample.step1'), t('recipes.sample.step2'), t('recipes.sample.step3')],
            tip: t('recipes.sample.tip'),
          }}
        />
      ) : answer.recipes.length === 0 ? (
        <p className="rounded-control bg-muted p-3">{t('recipes.noRecipes')}</p>
      ) : (
        answer.recipes.map((r) => <RecipeCard key={r.title} recipe={r} />)
      )}
      <p className="text-caption text-text-2">{t('recipes.disclaimer')}</p>
    </section>
  );
}

function RecipeCard({ recipe }: { recipe: RecipeAnswer['recipes'][number] }) {
  const { t } = useTranslation();
  return (
    <article className="grid gap-3 card p-4 sm:p-5">
      <div>
        <h3 className="text-title font-bold break-words">{recipe.title}</h3>
        <p className="text-caption font-semibold text-text-2">
          {t('recipes.minutes', { count: recipe.minutes })} · {t('recipes.serves', { count: recipe.serves })}
        </p>
      </div>
      {recipe.uses.length > 0 && (
        <p>
          <span className="font-bold">{t('recipes.uses')}: </span>
          {recipe.uses.join(', ')}
        </p>
      )}
      {recipe.alsoNeeded.length > 0 && (
        <p>
          <span className="font-bold">{t('recipes.alsoNeeded')}: </span>
          {recipe.alsoNeeded.join(', ')}
        </p>
      )}
      <ol className="grid list-decimal gap-1.5 pl-5">
        {recipe.steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      {recipe.tip && <p className="rounded-control bg-primary-soft p-3 text-caption font-semibold text-primary-ink">{recipe.tip}</p>}
    </article>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-4 card p-4 sm:p-5">
      <h2 id={id} className="text-title font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}
