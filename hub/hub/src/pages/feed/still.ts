// When a press on a card counts. A second press right after the first finds the next card under the same finger, and nobody
// has seen that one yet. So a card first stands still for a moment, and between two skips there is a longer one. A press that
// does not count is forgotten: nothing looks pressed, and it is not kept for later.
//
// It goes by the clock and not by a timer: a page that is busy for a moment opens the card no later, so an honest press is
// never lost. Undo and going back are not asked here: they are free at any time.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** How long a card has stood still before it takes a press or a key. */
export const STILL_MS = 250;
/** How long after a Skip no second one counts, from the first press on; never before the card has stood still either. */
export const SKIP_AGAIN_MS = 600;

/** The rule alone, with the time handed in. */
export interface Gate {
  /** It stands still from then on; Infinity: there is no card. */
  stands(from: number): void;
  /** Whether a press on the card counts. */
  open(now: number): boolean;
  /** Whether a Skip counts; one that does begins the wait for the next. */
  skip(now: number): boolean;
  /** Going on through cards one went back to is free; the next Skip waits from here all the same. */
  went(now: number): void;
  /** How long until a press counts, and a Skip. */
  waits(now: number): { press: number; skip: number };
}

export function createGate(): Gate {
  let since = Infinity;
  let skipped = -Infinity;
  const waits = (now: number): { press: number; skip: number } => {
    const press = Math.max(0, since + STILL_MS - now);
    return { press, skip: Math.max(press, skipped + SKIP_AGAIN_MS - now) };
  };
  return {
    stands(from) { since = from; },
    open: (now) => waits(now).press === 0,
    skip(now) {
      if (waits(now).skip > 0) return false;
      skipped = now;
      return true;
    },
    went(now) { skipped = now; },
    waits,
  };
}

export interface Still {
  /** false: a press on the card does not count now. */
  open: () => boolean;
  /** Asked at the press of Skip or Next, and by the swipe and the arrow that do the same. */
  skip: () => boolean;
  went: () => void;
  /** For those who press by program (tests, pictures): `card` while no press on it counts, `skip` while only Skip does not. */
  early: 'card' | 'skip' | undefined;
}

export interface StillOf {
  /** The card on the screen; '' while there is none. */
  id: string;
  /** How long its movement takes; 0 when it only stands there, and again when it is over. */
  lasts: number;
  /** The card is only looked at: everything on it can be pressed at once. */
  free: boolean;
  place: RefObject<HTMLElement | null>;
}

/** The timers only say it afterwards, so a hair later than the clock. */
const AFTER_MS = 5;

export function useStill({ id, lasts, free, place }: StillOf): Still {
  const [gate] = useState(createGate);
  const [early, setEarly] = useState<Still['early']>('card');
  const isFree = useRef(free);
  isFree.current = free;

  // A press that comes too early never reaches its button, so the button does not look pressed either. A swipe that begins
  // there is still seen (useGestures.ts listens on the same element).
  useEffect(() => {
    const card = place.current;
    if (!card) return undefined;
    let refused = false;
    const stop = (e: Event): void => {
      if (e.type === 'pointerdown') {
        const { press, skip } = gate.waits(e.timeStamp);
        const on = e.target instanceof Element ? e.target : null;
        const isNext = !!on?.closest('[data-feed-next]');
        // The open field of a new Feed answers nothing by being pressed. Refused, its words would be typed into nothing.
        const isField = !!on?.closest('[data-opening] textarea');
        refused = !isFree.current && !isField && (press > 0 || (isNext && skip > 0));
      }
      if (!refused) return;
      e.stopPropagation();
      // The button would take the keyboard otherwise.
      if (e.type === 'mousedown') e.preventDefault();
      if (e.type === 'click') refused = false;
    };
    const kinds = ['pointerdown', 'mousedown', 'click'] as const;
    for (const k of kinds) card.addEventListener(k, stop, true);
    return () => { for (const k of kinds) card.removeEventListener(k, stop, true); };
  }, [gate, place]);

  const known = useRef('');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useLayoutEffect(() => {
    // Its movement is over: the clock was set when it began.
    if (known.current === id && lasts === 0) return;
    known.current = id;
    timers.current.forEach(clearTimeout);
    setEarly('card');
    const now = performance.now();
    gate.stands(id === '' ? Infinity : now + lasts);
    if (id === '') return;
    const { press, skip } = gate.waits(now);
    timers.current = [setTimeout(() => setEarly(skip > press ? 'skip' : undefined), press + AFTER_MS)];
    if (skip > press) timers.current.push(setTimeout(() => setEarly(undefined), skip + AFTER_MS));
  }, [gate, id, lasts]);
  useEffect(() => () => {
    timers.current.forEach(clearTimeout);
    known.current = '';
  }, []);

  const open = useCallback(() => gate.open(performance.now()), [gate]);
  const skip = useCallback(() => gate.skip(performance.now()), [gate]);
  const went = useCallback(() => gate.went(performance.now()), [gate]);
  return { open, skip, went, early };
}
