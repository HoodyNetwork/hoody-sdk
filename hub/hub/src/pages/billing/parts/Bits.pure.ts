// Billing text shared by the page, checkout and terminal.
import type { Translate } from '@kit';
import type strings from '../strings.en.json';
import type { Word } from '../types';

export type T = Translate<typeof strings>;
export type FundsStage = 'form' | 'sending' | 'leaving' | 'held';

/** The payment step under the title in Add funds and Checkout. */
export function fundsSubtitle(t: T, stage: FundsStage): string {
  if (stage === 'leaving') return t('top.ledeLeaving');
  if (stage === 'held') return t('top.ledeHeld');
  if (stage === 'sending') return t('top.ledeSending');
  return t('top.lede');
}

/** A word (key + values) as text. */
export const say = (t: T, w: Word): string => t(w.k, w.v);

/** A price and what it is counted by, in two parts that read as the whole: "$10" and " / month", "$10" and "/Monat". A language
 *  that writes no slash has one part. */
export function priceParts(words: string): [string, string] {
  const at = words.search(/\s*\//);
  return at < 1 ? [words, ''] : [words.slice(0, at), words.slice(at)];
}
