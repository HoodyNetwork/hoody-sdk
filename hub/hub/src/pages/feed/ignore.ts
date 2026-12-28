// "Ignore": one press, and a card that asks or proposes something is gone for good. Nothing is decided and the Bot hears nothing. To
// go past a card is something else: it is left for later, and may come back. Neither is an answer, so the card still takes one when
// somebody goes back to it. Pure: no React, no request.
import type { Press } from './deck';
import type { Card } from './types';

type Kind = Pick<Press, 'kind'>;
/** The press that ignores this card; null: it asks and proposes nothing, or its agent does not know how. What an idea calls "not for
 *  me" is the same thing: nothing is made of it, and it does not come back. */
export function ignoreOf({ kind, can }: Pick<Card, 'kind' | 'can'>): Press | null {
  if (kind !== 'question' && kind !== 'idea') return null;
  return can.includes('ignore') ? { kind: 'ignore' } : kind === 'idea' && can.includes('not_for_me') ? { kind: 'not_for_me' } : null;
}
export const isIgnored = (card: Pick<Card, 'kind'>, { kind }: Kind): boolean => kind === 'ignore' || (card.kind === 'idea' && kind === 'not_for_me');
/** Whether something was said to the card: not where it was left for later or ignored. */
export const isAnswered = (card: Pick<Card, 'kind'>, press: Kind): boolean => press.kind !== 'skip' && !isIgnored(card, press);
