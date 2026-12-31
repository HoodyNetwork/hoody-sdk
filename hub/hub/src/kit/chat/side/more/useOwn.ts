// The person's own terminals beside a chat: which ones stand in the row, what they are called and which one is in front. Kept for each chat,
// per account, in this web browser. It holds numbers and names only: a terminal itself lives on its computer, whatever is kept here.
import { useCallback, useState } from 'react';
import { hostEnv, isRecord, useCore } from '@core';

export interface OwnTab { readonly n: number; readonly name?: string }
export interface Own {
  readonly tabs: readonly OwnTab[];
  /** The number in front; 0: what the agent did stands in front, where the row has that entry. */
  readonly front: number;
}
export interface OwnTabs extends Own {
  readonly pick: (n: number) => void;
  /** Puts a number in the row, in front; one that is there already only comes to the front. */
  readonly open: (n: number, at?: number) => void;
  readonly close: (n: number) => void;
  readonly rename: (n: number, name: string) => void;
}

const KEY = 'hub.v3.chat.own';
/** The chats last used are kept. */
const KEEP = 100;
export const NAME_MAX = 40;
export const FIRST: Own = { tabs: [{ n: 1 }], front: 0 };

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0;
export function ownOf(v: unknown): Own {
  if (!isRecord(v) || !Array.isArray(v.tabs)) return FIRST;
  const seen = new Set<number>();
  const tabs = v.tabs.flatMap((x: unknown): OwnTab[] => {
    if (!isRecord(x) || !isNumber(x.n) || seen.has(x.n)) return [];
    seen.add(x.n);
    return [{ n: x.n, ...(typeof x.name === 'string' && x.name.trim() ? { name: x.name.trim().slice(0, NAME_MAX) } : {}) }];
  });
  const front = v.front;
  return { tabs, front: isNumber(front) && seen.has(front) ? front : 0 };
}

const all = (): Record<string, unknown> => {
  try { const x: unknown = JSON.parse(hostEnv().local?.getItem(KEY) ?? '{}'); return isRecord(x) ? x : {}; } catch { return {}; }
};
/** What this browser would not store: kept until the page is closed. */
const unstored = new Map<string, Own>();
const kept = (id: string): Own => unstored.get(id) ?? ownOf(all()[id]);
function keep(id: string, own: Own): void {
  const { [id]: _was, ...rest } = all();
  const { local } = hostEnv();
  try {
    if (!local) throw new Error('NO_STORAGE');
    local.setItem(KEY, JSON.stringify(Object.fromEntries([...Object.entries(rest).slice(1 - KEEP), [id, own]])));
    unstored.delete(id);
  } catch { unstored.set(id, own); }
}

export const opened = (o: Own, n: number, at = o.tabs.length): Own =>
  (o.tabs.some((x) => x.n === n) ? { ...o, front: n } : { tabs: [...o.tabs.slice(0, at), { n }, ...o.tabs.slice(at)], front: n });
export function closed(o: Own, n: number): Own {
  const i = o.tabs.findIndex((x) => x.n === n);
  if (i < 0) return o;
  const tabs = o.tabs.filter((x) => x.n !== n);
  return { tabs, front: o.front === n ? (tabs[Math.min(i, tabs.length - 1)]?.n ?? 0) : o.front };
}
export const renamed = (o: Own, n: number, name: string): Own =>
  ({ ...o, tabs: o.tabs.map((x) => (x.n !== n ? x : name.trim() ? { n, name: name.trim().slice(0, NAME_MAX) } : { n })) });

/** `what`: one row of one chat on one computer. */
export function useOwn(what: string): OwnTabs {
  const id = `${useCore().account ?? ''}|${what}`;
  const [held, setHeld] = useState(() => ({ id, own: kept(id) }));
  const now = held.id === id ? held : { id, own: kept(id) };
  if (now !== held) setHeld(now);
  // Stored first, then shown: Undo and the end of a terminal can come when this row is no longer on the page.
  const put = useCallback((make: (o: Own) => Own) => {
    const own = make(kept(id));
    keep(id, own);
    setHeld((h) => (h.id === id ? { id, own } : h));
  }, [id]);
  return {
    ...now.own,
    pick: useCallback((n) => put((o) => (n ? opened(o, n) : { ...o, front: 0 })), [put]),
    open: useCallback((n, at) => put((o) => opened(o, n, at)), [put]),
    close: useCallback((n) => put((o) => closed(o, n)), [put]),
    rename: useCallback((n, name) => put((o) => renamed(o, n, name)), [put]),
  };
}
