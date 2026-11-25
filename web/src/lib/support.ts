/** Amounts offered after a pickup. The page also accepts them in ?amount=. */
export const SUPPORT_AMOUNTS = [20, 50, 100] as const;
export type SupportAmount = (typeof SUPPORT_AMOUNTS)[number];

/** Only the offered amounts: anything else in the address is ignored. */
export function parseAmount(raw: string | null): SupportAmount | null {
  const n = Number(raw);
  return (SUPPORT_AMOUNTS as readonly number[]).includes(n) ? (n as SupportAmount) : null;
}

/** A pickup collected in the last day, not yet thanked for. */
export function needsThanks(claim: { id: string; status: string; collectedAt?: string }, thanked: readonly string[], now = Date.now()): boolean {
  if (claim.status !== 'collected' || thanked.includes(claim.id)) return false;
  const at = claim.collectedAt ? Date.parse(claim.collectedAt) : NaN;
  return Number.isFinite(at) && now - at < 24 * 3_600_000;
}
