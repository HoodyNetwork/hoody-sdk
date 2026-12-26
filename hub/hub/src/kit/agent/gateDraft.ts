// What a person has written on a waiting card and not sent: the answer, the picked choice, the reason for a No; and whether they opened
// the lines of the file it names. It belongs to that one request. A host that draws one card of several in turn, or takes a card down with its tab (the Bots page), holds a store, and the
// words are there again when the same request is drawn again; the words of one request never stand on another's card. In memory only
// (an answer may hold a secret), and dropped once the request is gone (keepDrafts). No store (the AI page, the dock): the words live
// and go with the card, as ever. The tick "I read this text" is not kept: whoever comes back reads before allowing.
import { createContext, useContext, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';

/** The host's store: by request, by part of the card. */
export type GateDraftStore = Map<string, Map<string, unknown>>;

/** The store a host holds for the cards below it. */
export const GateDrafts = createContext<GateDraftStore | null>(null);
/** The request the card below stands for ('' = nothing is kept). */
export const GateDraftKey = createContext('');

/** useState for a part of a card that a person fills in. The card is mounted anew for another request (its React key). */
export function useGateDraft<T>(part: string, empty: T): [T, Dispatch<SetStateAction<T>>] {
  const store = useContext(GateDrafts);
  const key = useContext(GateDraftKey);
  const none = useRef(empty);
  const [value, set] = useState<T>(() => {
    const kept = key === '' ? undefined : store?.get(key);
    return kept?.has(part) ? (kept.get(part) as T) : empty;
  });
  useEffect(() => {
    if (!store || key === '') return;
    if (value === none.current) store.get(key)?.delete(part);
    else store.set(key, (store.get(key) ?? new Map<string, unknown>()).set(part, value));
  }, [store, key, part, value]);
  return [value, set];
}

/** Drops what was written for requests that are gone. `alive`: is this key's request still waiting? */
export function keepDrafts(store: GateDraftStore, alive: (key: string) => boolean): void {
  for (const key of [...store.keys()]) if (!alive(key)) store.delete(key);
}
