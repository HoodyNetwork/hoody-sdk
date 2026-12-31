// A page of all computers (VMs, Scripts) has a row of its own in the menu and one under the opened computer. While the one under
// the computer stands there marked, the general one leaves it the mark: the open page is marked once.
import { useLayoutEffect, useSyncExternalStore } from 'react';

const held: string[] = [];
const readers = new Set<() => void>();
const tell = () => { for (const f of [...readers]) f(); };
const listen = (f: () => void) => { readers.add(f); return () => { readers.delete(f); }; };

/** Under a computer: this page's row stands here, marked. */
export function useHoldsPage(id: string, marked: boolean): void {
  useLayoutEffect(() => {
    if (!marked) return;
    held.push(id);
    tell();
    return () => { held.splice(held.indexOf(id), 1); tell(); };
  }, [id, marked]);
}

/** The page whose mark stands under a computer now. */
export const useHeldPage = (): string | undefined => useSyncExternalStore(listen, () => held.at(-1), () => undefined);
