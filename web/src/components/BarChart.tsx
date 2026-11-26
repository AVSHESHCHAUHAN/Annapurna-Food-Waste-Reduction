/**
 * A small bar chart in theme colours: one bar per item (a day, usually),
 * each bar's height its share of the largest. Screen readers get one line
 * per bar; the drawing itself is hidden from them.
 */
export type Bar = { key: string; label: string; value: number; srLabel: string };

export function BarChart({ id, title, summary, empty, bars, framed = true }: { id: string; title: string; summary: string; empty: string; bars: Bar[]; framed?: boolean }) {
  const most = Math.max(1, ...bars.map((b) => b.value));
  const total = bars.reduce((n, b) => n + b.value, 0);
  return (
    <section aria-labelledby={id} className={`min-w-0 ${framed ? 'card p-4' : ''}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id={id} className="text-title font-bold">
          {title}
        </h2>
        <p className="text-caption font-semibold text-text-2">{summary}</p>
      </div>
      {total === 0 ? (
        <p className="mt-3 text-text-2">{empty}</p>
      ) : (
        <ol className="mt-4 grid h-40 items-end gap-2" style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}>
          {bars.map((b) => (
            <li key={b.key} className="flex h-full min-w-0 flex-col items-center justify-end gap-1">
              <span aria-hidden="true" className="text-caption font-bold">
                {b.value || ''}
              </span>
              <span
                aria-hidden="true"
                className={`w-full rounded-t-control ${b.value ? 'bg-primary' : 'bg-muted'}`}
                // Data, not design: each bar's height is its share of the largest.
                style={{ height: `${Math.max(4, (b.value / most) * 100)}%` }}
              />
              <span className="sr-only">{b.srLabel}</span>
              <span aria-hidden="true" className="max-w-full truncate text-caption text-text-2">
                {b.label}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
