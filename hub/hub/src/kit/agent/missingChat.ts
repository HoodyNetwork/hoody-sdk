// The chats whose own page found that they are not there (deleted, or not for this account), by session id. The list of chats cannot
// always tell: past its first page a chat that is missing in it may only be old. AI & Bots does not lead back to one.
import { useEffect, useSyncExternalStore } from 'react';

let missing: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
const listen = (f: () => void) => { listeners.add(f); return () => void listeners.delete(f); };
const get = () => missing;

export function tellMissingChat(sid: string, is: boolean): void {
  if (missing.has(sid) === is) return;
  const next = new Set(missing);
  if (is) next.add(sid); else next.delete(sid);
  missing = next;
  for (const f of listeners) f();
}

/** Called by a chat's page. `reach`: whether its agent answers for this chat; one that cannot be reached says nothing about it. */
export function useTellMissingChat(sid: string, reach: string, heard: boolean): void {
  useEffect(() => {
    if (reach === 'missing') tellMissingChat(sid, true);
    else if (reach === 'ok' && heard) tellMissingChat(sid, false);
  }, [sid, reach, heard]);
}

export function useMissingChats(): ReadonlySet<string> {
  return useSyncExternalStore(listen, get, get);
}
