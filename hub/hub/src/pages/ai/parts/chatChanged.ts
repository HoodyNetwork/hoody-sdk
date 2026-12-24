// A chat renamed, closed or deleted (from the open chat's menu or a list row's), told to whatever may show it: the All computers
// list reads every computer's chats in its own readers, so it hears the chat's identity here and reloads that computer's part
// only (RowChat listShows decides whether it shows that chat); the open chat's own row read (chatComputer useChatSessionRow)
// reads that chat again. Nothing is kept: a reader mounted later reads anew.
import type { ChatId } from './closeAttempts';

const subs = new Set<(chat: ChatId) => void>();

/** Hears every chat changed from the open chat; returns the unsubscribe. */
export function onChatChanged(f: (chat: ChatId) => void): () => void {
  subs.add(f);
  return () => { subs.delete(f); };
}

/** Tells every list that `chat` changed (a listener that throws never keeps the others from hearing it). */
export function chatChanged(chat: ChatId): void {
  for (const f of [...subs]) { try { f(chat); } catch { /* a listener's own */ } }
}
