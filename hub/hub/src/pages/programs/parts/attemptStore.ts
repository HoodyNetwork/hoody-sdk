// One module-state store of a page's attempts, keyed by `opKey(part, rowKey)`: the shape parts/ops.ts (lifecycle
// ops), parts/edit.ts (edits) and parts/remove.ts (removals) share. Immutable snapshots (a new Map per change, so
// useSyncExternalStore sees each one), listeners, set/patch/clear/reset.
//
// The store ends with the session. On the web a session's end is a page load, which empties module state by itself; a
// terminal process goes on to the next session (sign-out and back in, the next account), where the last one's note
// would show for a press nobody there made, naming the last session's computer. Core drops its own held sends then
// (resetChanges), so nothing here could be checked or dismissed any more. A send or read-back still out then finds its
// attempt gone (each caller's identity check) and says nothing. Hooked at the first attempt kept: a page that never
// keeps one registers nothing.
import { onAuthPurge } from '@core';
import { useSyncExternalStore } from 'react';

export interface AttemptStore<T> {
  get: (key: string) => T | undefined;
  set: (key: string, a: T) => void;
  patch: (key: string, p: Partial<T>) => void;
  clear: (key: string) => void;
  /** Drops everything (tests, computer switch). */
  reset: () => void;
  subscribe: (l: () => void) => () => void;
  snapshot: () => ReadonlyMap<string, T>;
}

export function makeAttemptStore<T extends object>(): AttemptStore<T> {
  let attempts: ReadonlyMap<string, T> = new Map();
  const listeners = new Set<() => void>();
  const commit = (next: Map<string, T>): void => {
    attempts = next;
    for (const l of listeners) l();
  };
  let purgeHooked = false;
  const hookPurge = (): void => {
    if (purgeHooked) return;
    purgeHooked = true;
    try {
      onAuthPurge(() => { commit(new Map()); });
    } catch {
      /* a unit test's partial @core mock has no purge; the app's core always does */
    }
  };
  return {
    get: (key) => attempts.get(key),
    set(key, a) {
      hookPurge();
      commit(new Map(attempts).set(key, a));
    },
    patch(key, p) {
      const cur = attempts.get(key);
      if (cur) commit(new Map(attempts).set(key, { ...cur, ...p }));
    },
    clear(key) {
      if (!attempts.has(key)) return;
      const next = new Map(attempts);
      next.delete(key);
      commit(next);
    },
    reset() {
      commit(new Map());
    },
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    snapshot: () => attempts,
  };
}

/** Every attempt of `store`; re-renders on any change. */
export function useAttempts<T>(store: AttemptStore<T>): ReadonlyMap<string, T> {
  return useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
}
