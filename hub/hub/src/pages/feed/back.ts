// A card one went back to. For a question its place on the Map decides what is said and which answer stands pressed, not what
// was pressed on the card: the place can have been answered, changed or taken back since, on the Map, by "Take all", on
// another device, or by the Feed for the person. Pure: no React.
import type { Press } from './deck';
import type { Card, Place } from './types';
import { oneLine } from './words';

/** `same`: what was pressed still holds. `decided`: the place says something else by now. `open`: it was taken back. */
export type Since = 'same' | 'decided' | 'open';

const isAnswer = (press: Press | null): press is Press => press?.kind === 'choice' || press?.kind === 'own';

/** `isLast`: it was the last press, so the Map may not hold it yet. */
export function sinceThen(card: Pick<Card, 'kind'>, press: Press | null, place: Place | undefined, isLast: boolean): Since {
  if (card.kind !== 'question' || !place) return 'same';
  if (place.state === 'open') return isAnswer(press) && !isLast ? 'open' : 'same';
  if (place.value === '') return 'same';
  if (!isAnswer(press) || place.state === 'for_you') return 'decided';
  const said = oneLine(press.value ?? press.text ?? '');
  // The agent may keep only the beginning of one's own words.
  const now = oneLine(place.value).replace(/…$/, '');
  return now === said || (press.kind === 'own' && now !== '' && said.startsWith(now)) ? 'same' : 'decided';
}

/** The answer that stands pressed on it: the one the place holds now, or none when it is not one of the card's. */
export function pressNow(card: Pick<Card, 'choices'>, press: Press | null, place: Place | undefined, since: Since): Press | null {
  if (since === 'same') return press;
  const choice = since === 'decided' ? card.choices.find((c) => c.text === place?.value) : undefined;
  return choice ? { kind: 'choice', choice: choice.id, value: choice.text } : null;
}
