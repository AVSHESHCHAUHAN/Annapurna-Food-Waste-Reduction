/**
 * Where support payments go.
 *
 * LIVE: fill in only from the team's own bank papers, never a guess. Until
 * then the live site says the details are coming. The UPI QR image is our
 * own file, web/public/donate-qr.png.
 */
export type BankDetails = { accountNumber: string; ifsc: string; methods: readonly TransferMethod[] };
export type TransferMethod = 'NEFT' | 'IMPS' | 'RTGS';

export const LIVE_BANK: (BankDetails & { accountName: string; bankName: string }) | null = null;

/**
 * Test site and staging only (ENV.SAMPLE_PAYMENTS), always under a "Sample
 * details – do not pay" banner. The team's draft details (2026-12-02), shown
 * so the page can be reviewed; the real, checked details go in LIVE_BANK.
 * They cannot move money: the IFSC is not in a valid format (10 characters;
 * a real one has 11), and the QR holds plain text, not a UPI payment link.
 * The account and bank names come from the translation files.
 */
export const SAMPLE = {
  qrText: 'SAMPLE - Annapurna test site. This is not a payment code.',
  bank: { accountNumber: '9876 9876 9876', ifsc: 'HDFC000987', methods: ['NEFT', 'IMPS', 'RTGS'] } satisfies BankDetails,
};
