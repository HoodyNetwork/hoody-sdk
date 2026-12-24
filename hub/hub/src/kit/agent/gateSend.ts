// gateSend: a message must not answer an approval (or a question) the person has not seen. Sending declines the card that waits, so
// a card that arrives while they are in the message box, or while their text stands in it, holds the first send back: nothing goes
// out, the text stays, and the host says in one line what waits and what sending does. A second, separate press sends. One rule for
// every chat (Composer.tsx, Composer.term.tsx); the card itself never takes the keyboard from the box.
import { useCallback, useLayoutEffect, useRef } from 'react';

export const GATE_SEND = {
  /** A press this soon after one that was held back is the same one: a double press, or a key still held. */
  ms: 300,
  /** The same where a held key cannot be told from a new press (many terminals): longer than the pause before a key repeats. */
  heldKeyMs: 800,
  now: (): number => performance.now(),
};

/** Asks before each send whether it may go out. `gateId`: the card a send would decline; `writing`: the person is in the box, or
 *  their text or files are, or a note offers to send a message; `onHeld`: a send was held back for that card, told once. */
export function useGateSend(o: { gateId: string | null | undefined; writing: () => boolean; onHeld?: (gateId: string) => void; separateMs?: number }): (repeat?: boolean) => boolean {
  const live = useRef(o);
  live.current = o;
  const id = o.gateId ?? null;
  // The card there when the box opens is not an arrival: the person came to the box past it.
  const known = useRef(id);
  /** The last card there was, also while none is there. */
  const last = useRef(id);
  const unseen = useRef(false);
  /** When a send was last held back for this card. */
  const heldAt = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (known.current === id) return;
    known.current = id;
    // Gone for one read and back: the same card, as far as it was seen and told.
    if (id === null || id === last.current) return;
    last.current = id;
    heldAt.current = null;
    unseen.current = live.current.writing();
  }, [id]);
  return useCallback((repeat = false) => {
    const card = known.current;
    if (!unseen.current || card === null) return true;
    const now = GATE_SEND.now();
    const told = heldAt.current;
    if (told !== null && !repeat && now - told >= (live.current.separateMs ?? GATE_SEND.ms)) { unseen.current = false; return true; }
    heldAt.current = now;
    if (told === null) live.current.onHeld?.(card);
    return false;
  }, []);
}
