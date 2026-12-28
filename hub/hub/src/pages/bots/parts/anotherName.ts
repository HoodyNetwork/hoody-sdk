// "Suggest another name" for a Bot link. The API draws the name (a read; it reserves nothing), so another one is another
// read: until it answers, the name that stands is still the name. A form shows `suggested` and sends that same name.
import { useRef, useState } from 'react';
import type { LinkOffer } from '../data';

/** Reads the link offer again: the page's own query of it (useLinkOffer's `refetch`), so every place that shows the
 *  suggestion follows. */
export type RenewOffer = () => Promise<{ data?: LinkOffer | undefined; isError: boolean }>;

export interface AnotherName {
  /** The suggested name that stands now; '' when there is none. */
  suggested: string;
  /** Another one is being read. */
  asking: boolean;
  /** The last press brought no other name (none, or the same again): the old one stands. */
  none: boolean;
  /** Asks for a name other than `shown`, the one in the form; `onNew` runs in the same draw that shows it, never when
   *  none came or `drop` was called. */
  ask(shown: string, onNew?: () => void): void;
  /** The suggested name was sent: it stays the suggestion, also when the create failed. Every create reads the offer again
   *  when it ends, and the name must not change under the person. `ask` or `drop` takes its place. */
  hold(): void;
  /** Whatever is on its way changes nothing here any more, and a held name is let go: the person typed a name, the form
   *  starts afresh, or the held name may be used up. */
  drop(): void;
}

export function useAnotherName(offer: LinkOffer | undefined, renew: RenewOffer | undefined): AnotherName {
  const stands = offer?.suggestedLabel ?? '';
  const [asking, setAsking] = useState(false);
  const [none, setNone] = useState(false);
  // The read's own answer comes a moment before the page's offer follows it: until then the new name is shown over the one
  // it replaces. Any other offer (a create used the name up) wins at once.
  const [drawn, setDrawn] = useState<{ over: string; name: string } | null>(null);
  const [held, setHeld] = useState('');
  const turn = useRef(0);
  const suggested = held || (drawn && drawn.over === stands ? drawn.name : stands);
  const still = () => {
    turn.current += 1;
    setAsking(false);
    setNone(false);
  };
  return {
    suggested,
    asking,
    none,
    ask(shown, onNew) {
      if (asking || !renew) return;
      const mine = ++turn.current;
      setAsking(true);
      setNone(false);
      void renew().then((r) => (r.isError ? '' : r.data?.suggestedLabel ?? ''), () => '').then((name) => {
        if (turn.current !== mine) return;
        setAsking(false);
        if (name === '' || name === shown) return setNone(true);
        setHeld('');
        setDrawn({ over: stands, name });
        onNew?.();
      });
    },
    hold() {
      still();
      setHeld(suggested);
    },
    drop() {
      still();
      setHeld('');
    },
  };
}
