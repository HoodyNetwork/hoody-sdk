// The agents at work, one list for the whole page, the wall and the menu (working.ts finds them, logic.ts doingOf asks it). It stands beside
// the shelf, not in its entries: those are compared as they are when something is done to a browser.
/** The agent that works in a browser: its chat's name, and how many steps it has taken in this turn where the chat is open. */
export interface AtWork { name: string; steps?: number }

let now: ReadonlyMap<string, AtWork> = new Map();
const listeners = new Set<() => void>();
export const onAtWork = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const atWork = () => now;
export function setAtWork(next: ReadonlyMap<string, AtWork>) {
  if (JSON.stringify([...next]) === JSON.stringify([...now])) return;
  now = next;
  for (const l of [...listeners]) l();
}
