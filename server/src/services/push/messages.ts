import type { Listing } from '../../types/index.js';
import type { OrderEvent } from '../market.js';

/**
 * What a phone shows when food is posted nearby, in each launch language
 * (CLAUDE.md rule 13: server text too). tests/push.test.ts checks every
 * language has every message.
 */
export const PUSH_TEXT = {
  en: {
    donation: 'Free food near you',
    sale: 'Food on sale near you',
    km: '{{km}} km',
    testTitle: 'Annapurna alerts are on',
    testBody: 'You will hear about food posted near you.',
    reservedTitle: 'New reservation',
    reservedBody: '{{name}} reserved {{qty}} of {{title}}.',
    claimantCancelledTitle: 'Reservation cancelled',
    claimantCancelledBody: '{{name}} cancelled {{qty}} of {{title}}. It is available again.',
    withdrawnTitle: 'Pickup cancelled',
    withdrawnBody: '{{name}} withdrew {{title}}. Please do not go to collect it.',
    expiredTitle: 'Pickup time passed',
    expiredBody: 'Your reservation for {{title}} has ended.',
    reminderTitle: 'Pickup closes soon',
    reminderBody: 'Collect {{title}} in {{area}} within 30 minutes. Your code is in the app.',
    refusedTitle: 'Food refused at pickup',
    refusedBody: '{{name}} refused {{title}}: {{reason}}.',
    refusedSafetyBody: '{{name}} refused {{title}}: {{reason}}. The listing was taken down and other pickups cancelled.',
    reason_too_salty: 'too salty',
    reason_too_spicy: 'too spicy',
    reason_smells_off: 'smells off',
    reason_looks_spoiled: 'looks spoiled',
    reason_not_as_described: 'not as described',
    reason_unsafe_packing: 'unsafe packing',
    reason_other: 'other reason',
  },
  hi: {
    donation: 'आपके पास मुफ़्त खाना',
    sale: 'आपके पास सस्ता खाना',
    km: '{{km}} किमी',
    testTitle: 'अन्नपूर्णा अलर्ट चालू हैं',
    testBody: 'आपके पास खाना पोस्ट होने पर आपको बताया जाएगा।',
    reservedTitle: 'नई बुकिंग',
    reservedBody: '{{name}} ने {{title}} की {{qty}} सर्विंग बुक कीं।',
    claimantCancelledTitle: 'बुकिंग रद्द',
    claimantCancelledBody: '{{name}} ने {{title}} की {{qty}} सर्विंग रद्द कीं। यह फिर से उपलब्ध है।',
    withdrawnTitle: 'पिकअप रद्द',
    withdrawnBody: '{{name}} ने {{title}} हटा दिया। कृपया इसे लेने न जाएँ।',
    expiredTitle: 'पिकअप का समय निकल गया',
    expiredBody: '{{title}} की आपकी बुकिंग समाप्त हो गई।',
    reminderTitle: 'पिकअप का समय जल्द खत्म',
    reminderBody: '{{area}} से {{title}} 30 मिनट के अंदर लें। आपका कोड ऐप में है।',
    refusedTitle: 'पिकअप पर खाना लौटाया गया',
    refusedBody: '{{name}} ने {{title}} लौटा दिया: {{reason}}।',
    refusedSafetyBody: '{{name}} ने {{title}} लौटा दिया: {{reason}}। लिस्टिंग हटा दी गई और बाकी पिकअप रद्द कर दिए गए।',
    reason_too_salty: 'बहुत नमकीन',
    reason_too_spicy: 'बहुत तीखा',
    reason_smells_off: 'बदबू आ रही है',
    reason_looks_spoiled: 'खराब दिख रहा है',
    reason_not_as_described: 'जैसा बताया था वैसा नहीं',
    reason_unsafe_packing: 'पैकिंग असुरक्षित',
    reason_other: 'अन्य कारण',
  },
} as const;

export type PushLanguage = keyof typeof PUSH_TEXT;

/** The payload the service worker turns into a notification. Only public facts: no address. */
export type PushMessage = { title: string; body: string; url: string; tag: string };

export function nearbyMessage(language: PushLanguage, listing: Pick<Listing, 'id' | 'kind' | 'title' | 'area'>, distanceKm: number): PushMessage {
  const text = PUSH_TEXT[language];
  const km = text.km.replace('{{km}}', (Math.round(distanceKm * 10) / 10).toFixed(1));
  return {
    title: listing.kind === 'donation' ? text.donation : text.sale,
    body: `${listing.title} · ${km} · ${listing.area}`,
    url: `/listing/${listing.id}`,
    tag: `listing-${listing.id}`,
  };
}

export function testMessage(language: PushLanguage): PushMessage {
  const text = PUSH_TEXT[language];
  return { title: text.testTitle, body: text.testBody, url: '/discover', tag: 'test' };
}

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(values[k] ?? ''));

/**
 * About one order, in the device's language. Only what the person already
 * knows: no address and never the pickup code (notifications show on a
 * locked screen).
 */
export function orderMessage(language: PushLanguage, event: OrderEvent): PushMessage {
  const text = PUSH_TEXT[language];
  const c = event.claim;
  const v = { qty: c.quantity, title: c.listingTitle, area: c.area };
  const [title, body] =
    event.kind === 'reserved'
      ? [text.reservedTitle, fill(text.reservedBody, { ...v, name: c.claimantName })]
      : event.kind === 'cancelledByClaimant'
        ? [text.claimantCancelledTitle, fill(text.claimantCancelledBody, { ...v, name: c.claimantName })]
        : event.kind === 'reminder'
          ? [text.reminderTitle, fill(text.reminderBody, v)]
          : event.kind === 'refused'
            ? [text.refusedTitle, fill(event.takenDown ? text.refusedSafetyBody : text.refusedBody, { ...v, name: c.claimantName, reason: text[`reason_${c.refusal?.reason ?? 'other'}`] })]
          : event.why === 'withdrawn'
            ? [text.withdrawnTitle, fill(text.withdrawnBody, { ...v, name: c.ownerName })]
            : [text.expiredTitle, fill(text.expiredBody, v)];
  return { title, body, url: '/orders', tag: `order-${c.id}` };
}
