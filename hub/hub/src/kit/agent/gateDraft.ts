// What a person has written on a waiting card and not sent: the answer, the picked choice, the reason for a No; and whether they opened
// the lines of the file it names. It belongs to that one request: the words are there again when the same request is drawn again, on the
// same page or another (the AI page, the dock and a Board tile draw the same chat in turn), and the words of one request never stand on
// another's card. In memory only (an answer may hold a secret): gone once the request is (keepDrafts), when the account or the realm
// changes, and with the tab. A host that draws one card of several in turn (the Bots page) holds a store of its own; every other card of
// a chat uses the one here (chatGateKey). A card with no key keeps nothing: the words live and go with it. The tick "I read this text"
// is not kept: whoever comes back reads before allowing.
import { createContext, useContext, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { onBump } from '@core';
import { convKey, type ConversationSource, type ConvSnapshot, type GateRef } from './source';

/** The host's store: by request, by part of the card. */
export type GateDraftStore = Map<string, Map<string, unknown>>;

/** The store a host holds for the cards below it. */
export const GateDrafts = createContext<GateDraftStore | null>(null);
/** The request the card below stands for ('' = nothing is kept). */
export const GateDraftKey = createContext('');

/** The store of every chat whose host holds none. */
const chats: GateDraftStore = new Map();
let watched = false;
function chatDrafts(): GateDraftStore {
  if (!watched) {
    watched = true;
    onBump(() => { chats.clear(); });
  }
  return chats;
}

/** Tests only: terminal test files share one process, and two of them may draw the same chat with the same request. */
export function resetGateDraftsForTests(): void { chats.clear(); }

const chatPart = (ref: ConversationSource['ref']): string => `${'sid' in ref ? convKey(ref) : `bot|${ref.bot}`}\n`;
/** The key of a chat's request in the store above: the same chat, wherever it is drawn. */
export const chatGateKey = (chat: ConversationSource['ref'], g: GateRef): string => `${chatPart(chat)}${g.id}:${g.generation}`;

/** useState for a part of a card that a person fills in. The card is mounted anew for another request (its React key). */
export function useGateDraft<T>(part: string, empty: T): [T, Dispatch<SetStateAction<T>>] {
  const host = useContext(GateDrafts);
  const key = useContext(GateDraftKey);
  const store = host ?? (key === '' ? null : chatDrafts());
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

/** The chat's requests as its agent just named them: not a chat still loading, a saved copy, or one that cannot be reached. A request
 *  whose number is still missing (`addressing`: no id until the read that follows) may be the one the words belong to. */
const gatesRead = (s: ConvSnapshot): boolean =>
  s.turnConfirmed === true && !s.gates.some((g) => g.addressing)
  && !s.saved && s.facts.reach === 'ok' && s.facts.state !== 'loading' && s.facts.state !== 'gone'
  && s.activity?.phase !== 'catching_up' && s.activity?.phase !== 'reconnecting' && s.activity?.phase !== 'lost';

/** For the view that draws a chat's cards: lets go of the words for its requests that wait no more. Another chat's stay. */
export function useKeepChatDrafts(source: ConversationSource, snap: ConvSnapshot): void {
  const host = useContext(GateDrafts);
  useEffect(() => {
    if (host !== null || !gatesRead(snap)) return;
    const chat = chatPart(source.ref);
    const waits = new Set(snap.gates.map((g) => chatGateKey(source.ref, g.ref)));
    keepDrafts(chats, (key) => !key.startsWith(chat) || waits.has(key));
  }, [host, source, snap]);
}
