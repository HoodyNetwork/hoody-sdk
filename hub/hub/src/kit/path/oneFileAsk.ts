// The one call that opens the window of a link to one file. The app mounts that window once (shell/OneFileSlot.tsx), so every menu with
// a path leads to the same one. Kept apart from the reads (oneFile.ts): the shell needs only this.
import { useSyncExternalStore } from 'react';
import type { Target } from '@core';

export interface OneFileAsk { readonly target: Target; readonly name: string; readonly path: string }

let asked: OneFileAsk | null = null;
const listeners = new Set<() => void>();
const set = (next: OneFileAsk | null): void => { asked = next; for (const l of [...listeners]) l(); };
const now = (): OneFileAsk | null => asked;
const listen = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const openOneFile = (ask: OneFileAsk): void => set(ask);
export const closeOneFile = (): void => set(null);
export const useOneFileAsk = (): OneFileAsk | null => useSyncExternalStore(listen, now, now);
