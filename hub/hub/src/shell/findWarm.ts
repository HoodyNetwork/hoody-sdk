// The search window's file, and the window itself drawn closed: made ready once the page has come to rest, and at the latest when the
// pointer or the focus is on the search. The first opening then draws its rows and nothing else.
import { memo } from 'react';
import type { CommandPalette } from './CommandPalette';

type Palette = ReturnType<typeof memo<typeof CommandPalette>>;
let made: { of: typeof CommandPalette; palette: Palette } | undefined;

/** The same component at each call: another one would be another window. */
export const loadPalette = async (): Promise<Palette> => {
  const { CommandPalette: of } = await import('./CommandPalette');
  if (made?.of !== of) made = { of, palette: memo(of) };
  return made.palette;
};

let wanted = false;
const hosts = new Set<() => void>();

/** Asks for the window to be made ready. A failure leaves the open free to try again. */
export function warmFind(): void {
  wanted = true;
  void loadPalette().catch(() => undefined);
  hosts.forEach((tell) => tell());
}

/** For useSyncExternalStore: whether it has been asked for. */
export const findWanted = (): boolean => wanted;
export function onFindWanted(tell: () => void): () => void {
  hosts.add(tell);
  return () => { hosts.delete(tell); };
}
