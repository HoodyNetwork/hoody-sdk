// The program facts a person sees before joining (FirstUse and its .term sibling): as the API sends them, one line
// each; a line whose data is missing is dropped, never guessed.
import type { Me } from '../logic';
import type { T } from './types';

/** The program facts as the API sends them, one line each; a line whose data is missing is dropped. */
export function programFacts(t: T, me: Me): string[] {
  const facts = [me.ratePercent ? t('first.fact.rate', { rate: me.ratePercent }) : t('first.fact.rateUnknown')];
  if (me.creatorRatePercent && me.creatorThreshold !== null) facts.push(t('first.fact.creator', { rate: me.creatorRatePercent, n: me.creatorThreshold }));
  facts.push(t('first.fact.credit'));
  return facts;
}
