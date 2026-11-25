import type { Listing } from '../../types/index.js';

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
  },
  hi: {
    donation: 'आपके पास मुफ़्त खाना',
    sale: 'आपके पास सस्ता खाना',
    km: '{{km}} किमी',
    testTitle: 'अन्नपूर्णा अलर्ट चालू हैं',
    testBody: 'आपके पास खाना पोस्ट होने पर आपको बताया जाएगा।',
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
