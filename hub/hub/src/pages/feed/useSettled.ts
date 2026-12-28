// A card can be settled while somebody has it before them: answered in the Bot's chat, or on another device. Then the page goes on by
// itself, without a jump: the next card comes as after an answer. Whoever is writing on it is left alone.
import { useEffect, useRef } from 'react';
import type { Deck, DeckState } from './deck';
import type { Stop } from './line';
import { typedFor } from './own';
import type { Card } from './types';

/** So long it says why before the next one comes. */
const SAYS_MS = 1600;
/** Answered on another device: the agent does not say that, it only names another card first. */
const QUIET_MS = 300;

/** `at`: the card on the screen, `isAtRest`: it stands there. `stays`: it says something itself that is still to be read or pressed, so
 *  it waits for the person. `onGo` brings the next one. */
export function useSettled(deck: Deck, state: DeckState, stops: readonly Stop[], at: number, isAtRest: boolean, stays: (card: Card) => boolean, onGo: (from: number) => void): void {
  const card = stops[at]?.card;
  const isKept = card !== undefined && stays(card);
  const isOpen = card !== undefined && state.given[card.id] === undefined && !state.gone.includes(card.id);
  /** The card that was open here a moment ago: one that somebody goes back to later stays. */
  const was = useRef('');
  const isGone = card !== undefined && !isOpen && state.given[card.id] === undefined && was.current === card.id;
  // The card on the screen is always the first the agent names. It has to know everything first that happened here, and a page that
  // cannot be sure waits: nothing is on its way, and whatever stands before it is dealt with. The last card of all can be settled
  // elsewhere too: then the agent names none.
  const isElsewhere = isOpen && isAtRest && state.connected && state.feed !== null && state.outbox.length === 0
    && !state.order.includes(card.id) && stops.slice(0, at).every((x) => state.given[x.card.id] !== undefined || state.gone.includes(x.card.id));
  const go = useRef(onGo);
  useEffect(() => { go.current = onGo; });
  const id = card?.id ?? '';
  useEffect(() => {
    if (isKept || (!isGone && !isElsewhere) || typedFor(id) !== null) return undefined;
    const timer = setTimeout(() => {
      if (isElsewhere) deck.putAway(id);
      go.current(at);
    }, isElsewhere ? QUIET_MS : SAYS_MS);
    return () => clearTimeout(timer);
  }, [deck, id, at, isKept, isGone, isElsewhere]);
  useEffect(() => { if (isOpen) was.current = id; else if (was.current !== id) was.current = ''; }, [id, isOpen]);
}
