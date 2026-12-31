// The stores of the Automations changes (loops, TODOs), kept by the context they were made in (account,
// realm generation, computer ids) and what they are about, so leaving a detail and coming back shows the same outcome
// while a change is out or unknown, and useHeld shows it where a row that went away was. A store that holds nothing
// and is not shown is dropped; one whose context moved on is replaced by a fresh one.
import { alive, capture, type Ctx } from '@core';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { liveTarget } from '../liveTarget';

export interface KeptStore<V> {
  readonly ctx: Ctx;
  holds(): boolean;
  view(): V;
  subscribe(fn: () => void): () => void;
}

interface Kept {
  store: KeptStore<unknown>;
  mounted: number;
}
const kept = new Map<string, Kept>();
// A store's context names its computer by ids; its calls take the computer's current routing node (liveTarget), so a
// node move keeps the store and its outstanding change.
const liveCtx = (): Ctx => {
  const c = capture();
  return c.target ? { ...c, target: liveTarget(c.target) } : c;
};
const ctxKey = (c: Ctx) => [c.account ?? '', c.gen, c.target?.project.id ?? '', c.target?.container.id ?? ''].join('\n');

/** The full name useKept files `key` under now (the context, then the key): a confirm bound to it is discarded when the
 *  computer, the account, the realm generation or the key moves. */
export function keptTarget(key: string): string {
  return `${ctxKey(capture())}\n${key}`;
}

/** The kept store for `key` under the current context, made with `make` when there is none alive. */
export function useKept<S extends KeptStore<unknown>>(key: string, make: (ctx: Ctx) => S): S {
  const full = `${ctxKey(capture())}\n${key}`;
  const entry = useMemo(() => {
    const had = kept.get(full);
    if (had && alive(had.store.ctx)) return had;
    const fresh: Kept = { store: make(liveCtx()), mounted: 0 };
    kept.set(full, fresh);
    return fresh;
    // make is the caller's recipe for this key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);
  useEffect(() => {
    kept.set(full, entry);
    entry.mounted++;
    for (const [k, e] of kept) if (e !== entry && e.mounted === 0 && (!e.store.holds() || !alive(e.store.ctx))) kept.delete(k);
    return () => {
      entry.mounted--;
      if (entry.mounted === 0 && !entry.store.holds()) kept.delete(full);
    };
  }, [full, entry]);
  return entry.store as S;
}

/** The kept store for `key` under the current context when one is alive, never made: the change of a loop whose row is
 *  gone (deleted, or a replace whose answer was lost) stays reachable where its row was. */
export function useHeld<S extends KeptStore<unknown>>(key: string): S | null {
  const full = `${ctxKey(capture())}\n${key}`;
  const had = kept.get(full);
  const entry = had && alive(had.store.ctx) ? had : null;
  useEffect(() => {
    if (!entry) return;
    // What showed it before may have gone in this very drawing and dropped it: it is shown here now, so it is kept.
    if (!kept.has(full)) kept.set(full, entry);
    entry.mounted++;
    return () => {
      entry.mounted--;
      if (entry.mounted === 0 && !entry.store.holds()) kept.delete(full);
    };
  }, [full, entry]);
  return entry ? (entry.store as S) : null;
}

/** A send whose outcome is not known (still out, or its answer lost), beside the stores: a store is replaced when its context
 *  moves (a realm switch and back), and the new one starts from this, so the same send is not offered a second time. Only a
 *  definite answer or the person's Stop tracking removes it. */
export interface OpenSend<R> {
  /** Tells the store that tracks it now what came of it. */
  hear(r: R): void;
}
const openSends = new Map<string, OpenSend<never>>();

/** The name of an open send: the account, the computer and what it is about (`key` names the realm), whatever realm is shown. */
export const openSendKey = (c: Ctx, key: string): string => [c.account ?? '', c.target?.project.id ?? '', c.target?.container.id ?? '', key].join('\n');
export const openSendOf = <R>(at: string): OpenSend<R> | undefined => openSends.get(at) as OpenSend<R> | undefined;
export function keepOpenSend<R>(at: string, sent: OpenSend<R>): void {
  openSends.set(at, sent);
}
/** Its outcome is known, or the person let it go. With `sent`, only while it is that one: a later send under the name stays. */
export function dropOpenSend<R>(at: string, sent?: OpenSend<R>): void {
  if (sent === undefined || openSendOf<R>(at) === sent) openSends.delete(at);
}

/** Tests: every kept store and open send dropped (a page's tests share one context). */
export function resetKeptForTests(): void {
  kept.clear();
  openSends.clear();
}

export function useView<V>(store: KeptStore<V>): V {
  return useSyncExternalStore(store.subscribe, store.view, store.view);
}
