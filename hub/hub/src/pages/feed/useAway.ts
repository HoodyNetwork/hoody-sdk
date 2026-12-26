// Whether somebody comes back after a while away, and what is new since (away.ts): decided once per visit. A visit begins when
// the page is opened, and when it is looked at again after it lay hidden for as long. It looks at the Map and the drafts as they
// were read first in the visit: right after that the draft beside the question counts as opened.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AWAY_MS, WAIT_MS, awayOf, type Away } from './away';
import { refreshMade, refreshMap, useContent, useSeen, type LiveDeck } from './data';
import type { Deck } from './deck';
import type { Made, Place } from './types';

/** A read this much older than the visit is still the same look: the reads are not sent again within it (core's staleTime). */
const SAME_LOOK_MS = 15_000;

/** When this tab showed a deck last. A deck stays for as long as the account is here, and its card and what was read with it. */
const looked = new WeakMap<Deck, number>();

interface Visit {
  from: number;
  /** The tab kept a card from a look that is long ago: what is new since is not known before all is read again. */
  isOld: boolean;
}

export interface CameBack {
  /** null: not away, or not known yet. */
  away: Away | null;
  /** It is still being found out while a card is there already: it stands back for that moment, so that the question does not
   *  come first and is then replaced. */
  finding: boolean;
  /** This place was decided or taken back here, not on another device. */
  onDecided: (place: string) => void;
}

export function useAway({ deck, state, feed, places, made, readAt, unread }: LiveDeck): CameBack {
  const { visible } = useSeen();
  const [visit, setVisit] = useState<Visit>(() => ({ from: Date.now(), isOld: Date.now() - (looked.get(deck) ?? Infinity) > AWAY_MS }));
  const [away, setAway] = useState<Away | null | undefined>(undefined);
  const [late, setLate] = useState(false);
  const first = useRef<{ places?: readonly Place[] | undefined; made?: readonly Made[] | undefined }>({});
  /** The question was shown before this could be said. */
  const isShown = useRef(false);

  useEffect(() => () => { looked.set(deck, Date.now()); }, [deck]);
  const hiddenAt = useRef<number | null>(null);
  useLayoutEffect(() => {
    const since = hiddenAt.current;
    hiddenAt.current = visible ? null : Date.now();
    if (!visible || since === null || Date.now() - since <= AWAY_MS) return;
    first.current = {};
    isShown.current = false;
    setAway(undefined);
    setLate(false);
    setVisit({ from: Date.now(), isOld: true });
    refreshMap();
    refreshMade();
  }, [visible]);

  if (readAt.places >= visit.from - SAME_LOOK_MS) first.current.places ??= places;
  if (readAt.made >= visit.from - SAME_LOOK_MS) first.current.made ??= made;
  const isKnown = first.current.places !== undefined && first.current.made !== undefined;
  // The Feed counts what is new and what is decided: without both there is nothing to wait for.
  const waits = away === undefined && !isKnown && !unread && !late && state.connected && feed.counts.decided > 0 && (feed.counts.new > 0 || visit.isOld);
  useEffect(() => {
    if (!waits) return undefined;
    const timer = setTimeout(() => setLate(true), WAIT_MS);
    return () => clearTimeout(timer);
  }, [waits]);
  isShown.current ||= away === undefined && !waits && !isKnown && state.shown !== null;
  useLayoutEffect(() => {
    const { places: map, made: things } = first.current;
    if (away !== undefined || !map || !things) return;
    const found = awayOf(map, things, Date.now());
    setAway(found);
    if (found) deck.cameBack(found.made && !isShown.current ? { kind: 'new', made: found.made, last: found.last, first: found.first } : null);
  }, [away, isKnown, deck]);

  const own = state.back === 0 && state.shown?.type === 'own' && state.shown.own.kind === 'new' ? state.shown.own : null;
  // The card asks for what the draft calls open. Answered here on the Map, it is answered, and the next card comes.
  const [decided, setDecided] = useState('');
  const isAnswered = own !== null && decided !== '' && places?.some((p) => p.id === decided && p.state === 'decided' && own.made.open.includes(p.question)) === true;
  useEffect(() => { if (isAnswered) deck.next(); }, [isAnswered, deck]);

  // With little height nothing of the new draft stands beside its card. Once somebody went past the card the draft counts as
  // looked at there as well, as everywhere else: the next visit does not begin with it again.
  const past = state.seen.findLast((x) => x.shown.type === 'own' && x.shown.own.kind === 'new')?.shown;
  const id = past?.type === 'own' && past.own.kind === 'new' ? past.own.made.id : '';
  useContent(feed.id, id, made?.find((m) => m.id === id)?.seen === false);

  // A card that stands there already is not taken away for it, not for one frame: what somebody types in it would lose the focus.
  return { away: away ?? null, finding: waits || (isKnown && away === undefined && !isShown.current), onDecided: setDecided };
}
