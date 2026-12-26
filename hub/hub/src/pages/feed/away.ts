// Coming back after a while: when the last answer was, and the draft that was finished since and that nobody has opened. Decided
// once, from what the page read first, and kept for the visit (useAway.ts): a draft counts as opened as soon as its beginning
// stands beside the question, so the Map and the drafts of a moment later no longer say what was new.
// Pure: no React, no request, and the clock is handed in.
import type { Made, Place } from './types';
import { newestOf } from './stage';
import { currentOf, hasText } from './versions';

/** How old the last answer is when the page counts as come back to. Less is the same evening, or a look before work. */
export const AWAY_MS = 12 * 3_600_000;
/** How long the first card waits for the Map and the drafts to be read. After that the question stands there: a slow line must not
 *  hold it back, and a card that somebody reads already is not replaced. */
export const WAIT_MS = 4000;

const DAY_MS = 86_400_000;

/** Which words name the day: a day of this week by its name, an older one by its date. */
export type Day = 'today' | 'yesterday' | 'weekday' | 'date';

const midnight = (t: number): number => new Date(t).setHours(0, 0, 0, 0);
/** Whole days of the calendar here, so an answer of late last night is "yesterday". Rounded, for a day can have 23 or 25 hours. */
export function dayOf(at: number, now: number): Day {
  const days = Math.round((midnight(now) - midnight(at)) / DAY_MS);
  // The same day of last week has the name of today, so from there on the date stands.
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 7 ? 'weekday' : 'date';
}

/** The day itself, in the language of `locale`; '' where the word says it alone ("yesterday"). */
export function dayName(at: number, day: Day, now: number, locale: string): string {
  if (day === 'today' || day === 'yesterday') return '';
  const isOtherYear = new Date(at).getFullYear() !== new Date(now).getFullYear() && now - at > 180 * DAY_MS;
  return new Intl.DateTimeFormat(locale, day === 'weekday' ? { weekday: 'long' } : { day: 'numeric', month: 'long', ...(isOtherYear ? { year: 'numeric' } : {}) }).format(at);
}

/** The last answer, when it is long ago. */
export interface Last { place: string; at: number; day: Day; now: number }

export interface Away {
  last: Last;
  /** The draft that is newer than it and was not opened; null: nothing is new. */
  made: Made | null;
  /** It is the first thing this Feed has made. */
  first: boolean;
}

/** null: the last answer is not long ago, or there is none. The agent says when a place was decided; an older one that does not
 *  (0) says nothing here. */
export function awayOf(places: readonly Place[], made: readonly Made[], now: number): Away | null {
  const last = newestOf(places)[0];
  if (!last || last.at === 0 || now - last.at <= AWAY_MS) return null;
  const news = currentOf(made, hasText).filter((m) => m.state === 'draft' && !m.seen && m.judged !== true && m.at > last.at).sort((a, b) => b.at - a.at)[0] ?? null;
  return { last: { place: last.id, at: last.at, day: dayOf(last.at, now), now }, made: news, first: made.filter(hasText).length === 1 };
}

/** The card about it, one the page makes itself (parts/NewCard.tsx). It is about the time before the visit, so only its beginning
 *  makes one, never the turn of the deck's own cards. */
export interface NewCard { kind: 'new'; made: Made; last: Last; first: boolean }

/** What the draft calls open and still is: the agent names such questions by their words, and an answer given since closes one.
 *  `place` is '' for a question that is not on the Map yet, so it cannot be answered there. */
export const openIn = (made: Made, places: readonly Place[]): { question: string; place: string }[] =>
  made.open.flatMap((question) => {
    const place = places.find((p) => p.question === question);
    return place && place.state !== 'open' ? [] : [{ question, place: place?.id ?? '' }];
  });

/** How many of the person's own answers the draft was made from. What was answered after it was finished is not on it. */
export const answersIn = (made: Made, places: readonly Place[]): number =>
  places.filter((p) => p.state === 'decided' && made.restsOn.includes(p.id) && !made.open.includes(p.question) && (made.at === 0 || p.at <= made.at)).length;
