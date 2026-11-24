/**
 * Where support payments go.
 *
 * LIVE: fill in only from the team's own bank papers, never a guess. Until
 * then the live site says the details are coming. The UPI QR image is our
 * own file, web/public/donate-qr.png.
 */
export type BankDetails = { accountNumber: string; ifsc: string };

export const LIVE_BANK: (BankDetails & { accountName: string; bankName: string }) | null = null;

/**
 * Test site only (VITE_DEMO_MODE): clearly fake details, so the page can be
 * shown. None of them can move money: the QR holds plain text, not a UPI
 * payment link; the account number is all zeros; and the IFSC is not even
 * in a valid format (the 5th character of a real one is always 0).
 * The account and bank names come from the translation files.
 */
export const SAMPLE = {
  qrText: 'SAMPLE - Annapurna test site. This is not a payment code.',
  bank: { accountNumber: '0000 0000 0000', ifsc: 'SAMPLE00000' } satisfies BankDetails,
};
