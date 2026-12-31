// The pause of one computer is shown in two places at once, in the menu's foot and on the page beside it, each with a store of its
// own. What one of them learns, the other knows at once: a press here is said there without a read.
import { useEffect } from 'react';
import type { PauseStore } from '@kit';

const shown = new Map<string, Set<PauseStore>>();

/** Joins this store with the others of the same computer. The newer state wins (`gen`), so nothing is told back and forth. */
export function joinPause(computer: string, store: PauseStore): () => void {
  const all = shown.get(computer) ?? new Set<PauseStore>();
  shown.set(computer, all.add(store));
  const pass = (from: PauseStore, to: PauseStore) => {
    const [state, has] = [from.view().state, to.view().state];
    if (from !== to && state && (!has || has.gen < state.gen)) to.apply(state);
  };
  const tell = () => { for (const other of all) pass(store, other); };
  for (const other of all) pass(other, store);
  tell();
  const off = store.subscribe(tell);
  return () => {
    off();
    all.delete(store);
    if (!all.size && shown.get(computer) === all) shown.delete(computer);
  };
}

export function useSharedPause(computer: string, store: PauseStore | null): void {
  useEffect(() => (store && computer ? joinPause(computer, store) : undefined), [store, computer]);
}
