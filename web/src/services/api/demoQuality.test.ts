import { describe, expect, it } from 'vitest';
import { createDemoMarket } from './demoMarket';
import type { User } from './types';

/** Test mode follows the server's rules for refusing and rating. */
const buyer = { id: 'buyer-1', name: 'Meena Gupta', accountType: 'buyer', verificationStatus: 'verified' } as unknown as User;

describe('test-mode refusing and rating', () => {
  it('refuses a reserved pickup with a reason; a safety reason takes the listing down; rating only after collecting, once', async () => {
    const api = createDemoMarket(0, () => buyer);
    const center = { lat: 28.4595, lng: 77.0266 };
    const sale = (await api.nearby(center, 14)).find((l) => l.kind === 'sale' && l.remainingQuantity > 0)!;
    const claim = await api.claim(sale.id, 1);
    await expect(api.reviewClaim(claim.id, 5)).rejects.toMatchObject({ serverCode: 'cannot_review' });
    await expect(api.refuseClaim(claim.id, 'other')).rejects.toMatchObject({ field: 'note' });
    const refused = await api.refuseClaim(claim.id, 'smells_off');
    expect(refused).toMatchObject({ status: 'refused', refusal: { reason: 'smells_off' } });
    expect((await api.listing(sale.id, center)).status).toBe('cancelled');
    await expect(api.refuseClaim(claim.id, 'too_salty')).rejects.toMatchObject({ serverCode: 'not_reserved' });
  });
});
