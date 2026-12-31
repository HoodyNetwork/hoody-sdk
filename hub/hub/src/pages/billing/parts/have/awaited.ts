// Servers paid for in this window that do not run yet, by subscription or server id. The list of servers looks for them until they
// run, so one who closes the order window right after paying sees the server come by itself.
import { useEffect, useSyncExternalStore } from 'react';

/** Looked for this often in the first minute (a machine in stock is there in seconds), then less often, and no longer than an hour. */
export const SOON_MS = 5_000;
export const LATER_MS = 15_000;
const FIRST = 60_000;
const GIVE_UP = 60 * 60_000;

let awaited: ReadonlyMap<string, number> = new Map();
const listeners = new Set<() => void>();
const set = (next: ReadonlyMap<string, number>) => { awaited = next; for (const f of listeners) f(); };

/** Paid just now. The time of the first call counts. */
export function awaitServer(id: string, now = Date.now()): void {
  if (!awaited.has(id)) set(new Map(awaited).set(id, now));
}
export function serverIsThere(id: string): void {
  if (awaited.has(id)) set(new Map([...awaited].filter(([x]) => x !== id)));
}

/** `runs`: whether the lists read say that this one runs. `settingUp`: a server in the list is still being set up. */
export function useAwaited(runs: (id: string) => boolean, settingUp: boolean, again: () => void): void {
  const all = useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => awaited);
  const here = [...all.keys()].filter(runs).join(' ');
  useEffect(() => { for (const id of here.split(' ')) if (id) serverIsThere(id); }, [here]);
  const since = Math.max(0, ...[...all].filter(([id]) => !runs(id)).map(([, at]) => at));
  useEffect(() => {
    if (!since && !settingUp) return;
    let timer: ReturnType<typeof setTimeout>;
    const next = () => {
      const age = Date.now() - since;
      if (!settingUp && age > GIVE_UP) return;
      timer = setTimeout(() => { again(); next(); }, age < FIRST ? SOON_MS : LATER_MS);
    };
    next();
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `again` reads the same lists in every render
  }, [since, settingUp]);
}
