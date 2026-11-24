/**
 * How Annapurna earns (proposed 2026-11-24; shown on the pricing page and
 * when posting a sale). Not charged yet: payments are built with claims.
 *  - Donations: free for donors, and for NGOs with an NGO Darpan ID.
 *  - NGOs without a Darpan ID: the first 2 donations free, then a fee per pickup.
 *  - Sales: buyers pay the listed price only; the business pays a commission.
 */
export const SALE_COMMISSION = 0.1;
/** Never less than this per sale, in rupees, so tiny sales still cover costs. */
export const MIN_SALE_FEE = 5;
export const NO_DARPAN_FREE_DONATIONS = 2;
export const NO_DARPAN_PICKUP_FEE = 29;
/** A sale must be at least this much off the original price. */
export const MIN_SALE_DISCOUNT = 0.4;

/** What the business keeps from a sale total, after the commission. */
export function saleSplit(total: number): { fee: number; payout: number } {
  if (total <= 0) return { fee: 0, payout: 0 };
  const fee = Math.min(total, Math.max(MIN_SALE_FEE, Math.round(total * SALE_COMMISSION)));
  return { fee, payout: total - fee };
}

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
