// How many Feeds have a question open, as the Feed last read them: the overview lists them under "Needs you" and
// counts them there. The menu does not: its number is the same on every page, whatever was read. It holds for the account, the computer and the realm it was read in and for no other. The shell reads nothing for it: before the
// Feed was read it is 0.
import { onAuthPurge, useCore } from '@core';
import { useSyncExternalStore } from 'react';

const NONE = { at: '', count: 0 };
let last = NONE;
const watchers = new Set<() => void>();
const watch = (tell: () => void): (() => void) => {
  watchers.add(tell);
  return () => { watchers.delete(tell); };
};
const set = (next: typeof last): void => {
  if (last.at === next.at && last.count === next.count) return;
  last = next;
  for (const tell of watchers) tell();
};
onAuthPurge(() => set(NONE));

/** The place a number belongs to; '' without an account or a computer in use. */
export function useFeedAsksAt(): string {
  const { account, realm, target } = useCore();
  return account && target ? JSON.stringify([account, target.container.id, realm]) : '';
}

/** Said by the Feed (pages/feed), which knows them. */
export function sayFeedAsks(at: string, count: number): void {
  if (at) set({ at, count });
}

/** The list of Feeds was read anew, wherever: the number is never more than it says. */
export function capFeedAsks(at: string, most: number): void {
  if (last.at === at && last.count > most) sayFeedAsks(at, most);
}

export function useFeedAsks(): number {
  const at = useFeedAsksAt();
  const said = useSyncExternalStore(watch, () => last);
  return at && said.at === at ? said.count : 0;
}
