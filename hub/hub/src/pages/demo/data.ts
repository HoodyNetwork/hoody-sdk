// The demo page's data: its queries and mutations, declared in one place.
// The demo page is a template sample: it reads fixtures through core's pageFixtures (fixture builds only). A page with a live API declares its
// data with core's defineQuery/defineMutation.
import { pageFixtures } from '@core';
import type { OutcomeKind } from '@kit';
import { useSyncExternalStore } from 'react';

export type ItemStatus = 'active' | 'paused' | 'failed';

export interface Item {
  id: string;
  name: string;
  status: ItemStatus;
  owner: string;
  /** ISO time. */
  updatedAt: string;
  sizeBytes: number;
  /** The create attempt that made it, when the list says so (its `ref`): the one proof that an unknown create landed. */
  ref?: string;
}

const source = pageFixtures('demo')!;

/** Queries the fixture item list for the Demo page. */
export function useItems() {
  return source.useQuery<Item[]>('items');
}

/** Rename an item, or create one (`id: 'new'`, with the attempt's own `ref`). Its answer is a change outcome: `pending`
 *  means "may have gone through". */
export interface SaveVars {
  id: string;
  name: string;
  ref?: string;
}

/** Mutates a fixture item (create or rename) on the Demo page. */
export function useSaveItem() {
  return source.useMutation<Item, SaveVars>('save');
}

/** One save, kept under its account and the target it was sent for ('new' or the item's id), outside the page, so it
 *  outlives the drawer and the page: `outcome` is absent while the answer is on its way. A rename keeps the item it was
 *  sent for, so its drawer can reopen while a refresh leaves the item out. */
export interface Attempt {
  vars: SaveVars;
  outcome?: OutcomeKind;
  item?: Item;
}
const attempts = new Map<string, ReadonlyMap<string, Attempt>>();
const listeners = new Set<() => void>();
const EMPTY: ReadonlyMap<string, Attempt> = new Map();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** The account's saves by target. */
export function useAttempts(account: string): ReadonlyMap<string, Attempt> {
  return useSyncExternalStore(subscribe, () => attempts.get(account) ?? EMPTY, () => EMPTY);
}

/** Keeps (or, with no attempt, lets go) the account's save for a target. */
export function keepAttempt(account: string, target: string, a: Attempt | undefined): void {
  const next = new Map(attempts.get(account) ?? EMPTY);
  if (a) next.set(target, a);
  else next.delete(target);
  attempts.set(account, next);
  listeners.forEach((l) => l());
}

/** A save that is still on its way or "may have gone through": the only kind that holds its target. */
export const unresolved = (a: Attempt | undefined): a is Attempt => !!a && (a.outcome === undefined || a.outcome === 'pending');

/** Lets go of the account's save for a target once it has an answer (done, refused, failed), as the store holds it now:
 *  a settled save belongs to the drawer that showed it, never to the next one. */
export function dropSettled(account: string, target: string): void {
  const a = attempts.get(account)?.get(target);
  if (a && !unresolved(a)) keepAttempt(account, target, undefined);
}

/** Replaces (or, with no next, lets go) the account's save for a target only while the store still holds the very
 *  save that was shown: a proof read back or a warned stop acts on that one, never on a later save of the same target. */
export function replaceShown(account: string, target: string, shown: Attempt, next: Attempt | undefined): void {
  if (attempts.get(account)?.get(target) === shown) keepAttempt(account, target, next);
}

/** Tests: forget every account's saves. */
export function resetAttempts(): void {
  attempts.clear();
  listeners.forEach((l) => l());
}
