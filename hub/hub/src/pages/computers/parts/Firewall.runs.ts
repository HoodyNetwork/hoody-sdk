// Firewall changes of several steps (Block / Allow internet access, a preset's rules, an edit's add and remove), by
// account, realm and computer. A run the person confirmed goes on when its section goes away (another tab, page or
// computer shown), so what runs is kept here and not by the section: one that shows the computer again says so and
// starts no second run beside it. While one runs, closing the tab, a realm switch and a sign-out ask first (core leave.ts).
import { holdLeave } from '@core';
import { useSyncExternalStore } from 'react';

/** Block ('on') or Allow ('off') internet access, or any other change of several steps. */
export type FwRun = 'on' | 'off' | 'steps';

const runs = new Map<string, FwRun>();
const listeners = new Set<() => void>();
const changed = () => { for (const fn of [...listeners]) fn(); };
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};

/** What runs under this key now, or null. */
export const runOf = (key: string): FwRun | null => runs.get(key) ?? null;
export const useRun = (key: string): FwRun | null => useSyncExternalStore(subscribe, () => runOf(key), () => runOf(key));

/** Runs `steps` as this key's run; it ends when they end, however they end. */
export async function withRun(key: string, kind: FwRun, steps: () => Promise<void>): Promise<void> {
  const release = holdLeave('rules');
  runs.set(key, kind);
  changed();
  try {
    await steps();
  } finally {
    runs.delete(key);
    release();
    changed();
  }
}
