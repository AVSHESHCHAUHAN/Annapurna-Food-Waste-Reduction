/**
 * FSSAI's short film "Prevent Food Waste" (1 min 27 s), played from FSSAI's
 * own YouTube upload. We link to it and embed it; we never copy the file:
 * it is FSSAI's work, and its website policies disagree on whether copying
 * needs permission.
 */
export const FILM_ID = '660RdeA9xCQ';
export const FILM_WATCH_URL = `https://www.youtube.com/watch?v=${FILM_ID}`;

/**
 * YouTube's privacy-enhanced player. The page loads nothing from YouTube
 * until the visitor taps play; then this frame loads. The CSP's frame-src
 * allows this one origin and nothing else (tests/hosting.test.ts).
 */
export const FILM_EMBED_ORIGIN = 'https://www.youtube-nocookie.com';
export const FILM_EMBED_URL = `${FILM_EMBED_ORIGIN}/embed/${FILM_ID}?autoplay=1&rel=0`;
