// The public repository of the Hoody SDK and its number of stars, for whoever asks for one: the first page's head
// (parts/StarOffer.tsx) and the Free card of Plans (parts/StarWait.tsx). A file of its own, so that Plans does not fetch the first page.
import { alive, capture, defineQuery, defineRoute, isRecord } from '@core';
import { useEffect, useState } from 'react';

/** The public repository of the Hoody SDK, which is also the CLI. */
export const SDK_REPO = 'https://github.com/HoodyNetwork/hoody-sdk';

/** The number of stars in the API's social counters; null when it is hidden, missing or not a count. */
export function starsOf(raw: unknown): number | null {
  const data = isRecord(raw) && isRecord(raw.data) ? raw.data : {};
  const n = data.github;
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
}

export const socialStatsRoute = defineRoute({ method: 'GET', path: '/meta/social-stats', scope: 'base' });
const socialStats = defineQuery<unknown, number | null>(socialStatsRoute, { select: starsOf });
/** The one read of this page load, and its number (null: failed or not shown). Tests reset it. */
export const starsRead: { now: Promise<number | null> | null; stars: number | null } = { now: null, stars: null };
/** A failed read is not sent again. One that core cancelled because the realm was switched meanwhile did not fail: it is
 *  sent once more, in the realm shown now. */
const readStars = (more: boolean): Promise<number | null> => {
  const ctx = capture();
  return socialStats.fetch().catch(() => (more && !alive(ctx) ? readStars(false) : null));
};
/** The stars of the SDK's public repository, as the Hoody API counts them (never asked from GitHub); null while the
 *  read is out and when it gave none. Read once per page load: a public number needs no fresh read on a realm switch
 *  or on the way back to Home. */
export function useSdkStars(): number | null {
  const [stars, setStars] = useState(starsRead.stars);
  useEffect(() => {
    let live = true;
    starsRead.now ??= readStars(true).then((n) => (starsRead.stars = n));
    void starsRead.now.then((n) => { if (live) setStars(n); });
    return () => { live = false; };
  }, []);
  return stars;
}
