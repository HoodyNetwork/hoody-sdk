// Whose agents the left menu lists: those of every computer, or only of the one in the top bar. Every computer's is the way it starts:
// opening a chat takes its computer into the top bar, and a list that followed it would lose the others under the person's hand. Only
// the person's own choice ("This computer") narrows it, for this window, until another account comes.
import { useSyncExternalStore } from 'react';
import { onBump } from '@core';

export type MenuScope = 'here' | 'all';

let scope: MenuScope = 'all';
const subs = new Set<() => void>();
export function setMenuScope(v: MenuScope): void {
  if (v === scope) return;
  scope = v;
  for (const f of [...subs]) f();
}
onBump((reason) => { if (reason !== 'switch' && reason !== 'fallback') setMenuScope('all'); });

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const read = () => scope;
export const useMenuScope = (): MenuScope => useSyncExternalStore(subscribe, read, read);
