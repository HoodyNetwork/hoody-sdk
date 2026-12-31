// What a page says of the thing open in it, for the way back. A file of its own, so that a page takes nothing else along.
import { useLayoutEffect } from 'react';
import { useLocationEntry } from '@kit/nav';
import { useInPageBox } from '@kit/pageBox';
import type { Sign } from './way.pure';

export interface Here { name?: string; sign?: Sign; gone?: boolean; whole?: boolean; computer?: string }

let said: { key: string; here: Here } | null = null;
let rev = 0;
const told = new Set<() => void>();
export const saidNow = () => said;
export const saidRev = () => rev;
export const listenSaid = (f: () => void) => { told.add(f); return () => void told.delete(f); };
const say = (next: typeof said) => {
  said = next;
  rev++;
  for (const f of [...told]) f();
};

/** A page says what is open in it (`name`, `sign`), and `gone` when it is not there any more: then the way back passes it.
 *  `whole`: the open thing stands in place of its list, so the way back leads from it to the list; never while both stand side by side.
 *  `computer`: the id of the computer the open thing is on, where its address does not say it.
 *  Without it the shell names a Bot, a chat, a computer and a file by itself, and anything else by its page. */
export function useHere(here: Here): void {
  const key = useLocationEntry();
  const { name, gone, whole, computer } = here;
  const sign = JSON.stringify(here.sign);
  // A page in a tile is not where the person is.
  const boxed = useInPageBox();
  useLayoutEffect(() => {
    if (boxed) return;
    const mine = { key, here: { ...(name ? { name } : {}), ...(sign ? { sign: JSON.parse(sign) as Sign } : {}), ...(gone ? { gone } : {}), ...(whole ? { whole } : {}), ...(computer ? { computer } : {}) } };
    say(mine);
    return () => {
      if (said === mine) say(null);
    };
  }, [key, name, sign, gone, whole, computer, boxed]);
}
