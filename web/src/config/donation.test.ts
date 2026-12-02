import { describe, expect, it } from 'vitest';
import { LIVE_BANK, SAMPLE } from './donation';

// An IFSC is 4 letters, a 0, then 6 letters or digits (RBI format).
const VALID_IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;

describe('support payment details', () => {
  // The test site shows samples. They must never be able to move money,
  // even if someone copies them into a banking or UPI app.
  it('the samples cannot reach any real account', () => {
    expect(SAMPLE.qrText.toLowerCase()).not.toContain('upi:');
    expect(SAMPLE.qrText).toContain('not a payment code');
    // No bank transfer (NEFT, IMPS or RTGS) can be made without a valid IFSC.
    expect(SAMPLE.bank.ifsc).not.toMatch(VALID_IFSC);
  });

  it('real details, once added, are in a valid format', () => {
    if (LIVE_BANK) expect(LIVE_BANK.ifsc).toMatch(VALID_IFSC);
    else expect(LIVE_BANK).toBeNull();
  });
});
