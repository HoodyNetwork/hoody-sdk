// The question written about a thing and how its sending stands, kept while the Hub is open: the box comes and goes with its page (another
// tab, another program chosen, the computer restarting), and a question must not go with it. By account. A reload of the tab finds the words
// again, with what they mention (kit keptRow); they are never sent by themselves.
import { capture, keepsChanges, onBump, words as stored } from '@core';
import { keptRow, type AskStartOutcome } from '@kit';
import { useCallback, useSyncExternalStore } from 'react';

export interface Kept { words: string; said: AskStartOutcome | 'out' | null }
const EMPTY: Kept = { words: '', said: null };
const all = new Map<string, Kept>();
/** The boxes whose words of before a reload were looked for: once each, from then on the ones here count. */
const looked = new Set<string>();
const listeners = new Set<() => void>();
let hears = false;
const listen = (f: () => void) => {
  if (!hears) { hears = true; keptRow.onPick(() => { for (const [key, { words }] of all) if (words.includes('@')) store(key); }); }
  listeners.add(f);
  return () => { listeners.delete(f); };
};
/** The memory of this page, as a reload empties it: the tab's rows stay (also for tests). */
export function forgetKept(): void { all.clear(); looked.clear(); }
// Only the end of an account ends its words, as for the rows (core/words.ts). A session put aside or a late answer comes in the middle of
// writing: what stands in the box, or is on its way, stays as it is.
onBump((reason) => { if (!keepsChanges(reason) && reason !== 'fixture-boot') forgetKept(); });

export type Change = (now: Kept) => Partial<Kept>;

/** `key` is the account, then the thing (AskHere); `askhere|<thing>` names the box's mentions there. */
const partsOf = (key: string) => { const at = key.indexOf('|'), thing = key.slice(at + 1); return { account: key.slice(0, at), place: `askhere:${thing}`, mentions: `askhere|${thing}` }; };

function store(key: string): void {
  const { account, place, mentions } = partsOf(key);
  // An answer that comes after the sign-out writes nothing.
  if (account === '' || capture().account !== account) return;
  const { words, said } = all.get(key) ?? EMPTY;
  keptRow.put(account, place, words, { mentions, sending: said === 'out' || said === 'unknown' });
}

function keptOf(key: string): Kept {
  const here = all.get(key);
  if (here !== undefined || looked.has(key)) return here ?? EMPTY;
  looked.add(key);
  const { account, place, mentions } = partsOf(key);
  const back = keptRow.back(account, place, mentions);
  if (!back) return EMPTY;
  // They were on their way as the page went: they may have arrived.
  const kept: Kept = { words: back.text, said: back.sending ? 'unknown' : null };
  all.set(key, kept);
  return kept;
}

/** `change` works on what is kept at that moment, also after the box is gone (the answer to a sending comes later). */
export function useKept(key: string): [Kept, (change: Change) => void] {
  const read = () => keptOf(key);
  const kept = useSyncExternalStore(listen, read, read);
  const put = useCallback((change: Change) => {
    const now = keptOf(key);
    const next = { ...now, ...change(now) };
    if (next.words === '' && next.said !== 'out' && next.said !== 'unknown') all.delete(key);
    else all.set(key, next);
    store(key);
    listeners.forEach((f) => f());
  }, [key]);
  return [kept, put];
}

/** Everything kept is dropped (tests). */
export function resetKept(): void {
  for (const key of all.keys()) { const { account, place } = partsOf(key); stored.dropWords(account, place); }
  all.clear();
  looked.clear();
  listeners.forEach((f) => f());
}
