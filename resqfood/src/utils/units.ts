/**
 * Units read as text, not as data.
 *
 * "1 plates" is the kind of thing that makes an app feel unfinished, and it
 * appears everywhere a quantity does. One helper, used at every call site,
 * so the rule is not re-derived slightly differently on each screen.
 */

/** Units that are already singular, or never take one. */
const INVARIANT = new Set(['g', 'kg', 'l', 'ml', 'pcs', 'pc']);

const IRREGULAR: Record<string, string> = {
  boxes: 'box',
  loaves: 'loaf',
};

export function unitSingular(unit: string): string {
  const key = unit.trim().toLowerCase();
  if (INVARIANT.has(key)) return unit;
  if (IRREGULAR[key]) return IRREGULAR[key];
  return key.endsWith('s') ? unit.slice(0, -1) : unit;
}

/** "3 portions", "1 portion", "1 kg". */
export function quantityLabel(quantity: number, unit: string): string {
  return `${quantity} ${quantity === 1 ? unitSingular(unit) : unit}`;
}
