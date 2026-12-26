// The movement between two cards. The deck has already gone on when it begins, so a press is never waited for and never
// lost: what moves is only a picture of the card that leaves. After an answer it stands for a moment with the answer
// pressed, then it glides away; after Skip, Next and Back it glides at once. With reduced movement nothing moves.
import { motionOff } from '@kit';
import { useLayoutEffect, useRef, useState } from 'react';
import { shownId, type DeckState, type Press, type Shown } from './deck';

/** How long the pressed answer stands. The glide itself is --dur-3 in feed.module.css. */
export const HOLD_MS = 160;
export const GLIDE_MS = 240;

export interface Leaving {
  id: string;
  shown: Shown;
  press: Press | null;
  /** The pressed answer still stands. */
  holding: boolean;
  /** How long all of it takes, the answer standing and the glide. */
  lasts: number;
  /** The other way: back to a card of before, or an Undo. */
  back: boolean;
}

interface View { id: string; shown: Shown; back: number; seen: number; newest: string | null }

export function useLeaving(id: string, shown: Shown | null, state: DeckState, moves: boolean): Leaving | null {
  const last = useRef<View | null>(null);
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  useLayoutEffect(() => {
    const was = last.current;
    if (!was || !shown || was.id === id) return undefined;
    if (!moves || motionOff()) {
      setLeaving(null);
      return undefined;
    }
    const newest = state.seen.at(-1);
    // A skipped card one went back to and answered now: the press is a new one, though the card was looked at before.
    const anew = was.back > 0 && state.back === 0 && newest !== undefined && newest.key !== was.newest && shownId(newest.shown) === shownId(was.shown);
    const back = !anew && (state.back > was.back || state.seen.length < was.seen);
    const press = back || (was.back > 0 && !anew) ? null : (newest?.press ?? null);
    const holding = press !== null && press.kind !== 'skip';
    const lasts = (holding ? HOLD_MS : 0) + GLIDE_MS;
    setLeaving({ id: was.id, shown: was.shown, press, holding, lasts, back });
    const timers = [
      ...(holding ? [setTimeout(() => setLeaving((l) => (l ? { ...l, holding: false } : l)), HOLD_MS)] : []),
      setTimeout(() => setLeaving(null), lasts),
    ];
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only another card moves; the rest is read as it is then
  }, [id]);
  // After the effect above, so that it still finds the card of before.
  useLayoutEffect(() => { last.current = shown ? { id, shown, back: state.back, seen: state.seen.length, newest: state.seen.at(-1)?.key ?? null } : null; });
  return leaving;
}
