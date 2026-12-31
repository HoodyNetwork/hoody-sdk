// The page's words for a change's end, a problem and a partition, and the 429 countdown.
import type { Change, NotSent, Problem } from '../data';
import { hostEnv } from '@core';
import { useNow, type Translate } from '@kit';
import { ALIAS_KEY } from '../logic';
import type strings from '../strings.en.json';

export type T = Translate<typeof strings>;

export function problemText(t: T, p: Problem | { kind: 'empty' } | { kind: 'stale' }, secondsLeft?: number): string {
  switch (p.kind) {
    case 'rate':
      return t('problem.rate', { seconds: secondsLeft ?? p.retryAfter });
    case 'empty':
      return t('value.empty');
    case 'stale':
      return t('value.stale');
    default:
      return t(`problem.${p.kind}`);
  }
}

/** An entry's name as the web shows it: the Hub's own list of realm names by what it is, every other by its stored name. */
export const entryName = (t: T, key: string): string => (key === ALIAS_KEY && hostEnv().browserPage === true ? t('name.aliases') : key);

export function notSentText(t: T, why: NotSent): string {
  if (typeof why === 'object') return t(`crypto.${why.crypto}`);
  return t(`notSent.${why}`);
}

/** One line for a change that did not end done (null for done). */
export function changeText(t: T, c: Change, secondsLeft?: number): string | null {
  switch (c.outcome) {
    case 'done':
      return null;
    case 'held':
      return t('held.body');
    case 'not_sent':
      return notSentText(t, c.why);
    case 'refused':
      return t(c.why === 'gone' ? 'problem.gone' : 'notSent.changed');
    case 'failed':
      return problemText(t, c.problem, secondsLeft);
    case 'stale':
      return t('notSent.moved');
    case 'pending':
      return null;
  }
}

/** Seconds left of a 429 wait (0 when none): counts down once a second while `until` is set. The value is read from the
 * wall clock at each render, so it is right from the render a deadline is set (even long after the last tick, and
 * after the clock moved back); the hook only re-renders it a second apart, and only while seconds are left: a wait that
 * has run out keeps no timer (its `until` stays set until the next write replaces it). */
export function useCountdown(until: number | null): number {
  const left = until === null ? 0 : Math.max(0, Math.ceil((until - Date.now()) / 1000));
  useNow(left > 0);
  return left;
}

/** The wait a change asks for, as an end time (null: none). */
export function rateUntil(c: Change | null): number | null {
  return c && c.outcome === 'failed' && c.problem.kind === 'rate' ? Date.now() + c.problem.retryAfter * 1000 : null;
}
