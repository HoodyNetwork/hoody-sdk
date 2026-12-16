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
