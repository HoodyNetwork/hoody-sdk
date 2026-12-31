// Which talk an address opens: a Bot (/bots?sel=<key>) or an agent's chat (/ai/c/<sid>?computer=&realm=&idend=). Pure, so the early head
// (TalkWait.tsx) and its tests read an address the same way. Null for every other place, a list included.
import type { TalkAt } from '@kit/talkWait';

type Search = Readonly<Record<string, unknown>>;
const word = (v: unknown): string => (typeof v === 'string' ? v : '');

export function talkAt(path: string, search: Search): TalkAt | null {
  if (path === '/bots') {
    const key = word(search.sel);
    // `<computer>~<realm>~<id>`, as pages/bots/logic.ts parseBotKey reads it.
    return key.split('~').filter(Boolean).length === 3 ? { kind: 'bot', key } : null;
  }
  const sid = /^\/ai\/c\/([^/]+)$/u.exec(path)?.[1];
  if (!sid) return null;
  let id = sid;
  try { id = decodeURIComponent(sid); } catch { /* a broken address stays as it is written: it matches no chat */ }
  return { kind: 'chat', sid: id, computer: word(search.computer), realm: word(search.realm), idend: word(search.idend) };
}

/** The same talk, whatever else the address says (a tab, an open panel). */
export function sameTalk(a: TalkAt | null, b: TalkAt | null): boolean {
  if (!a || !b) return a === b;
  if (a.kind === 'bot' || b.kind === 'bot') return a.kind === 'bot' && b.kind === 'bot' && a.key === b.key;
  if (a.sid !== b.sid || a.realm !== b.realm) return false;
  // Two computers may have one name: the end of the id decides where both say it.
  return a.idend && b.idend ? a.idend === b.idend : a.computer === b.computer;
}

/** The talk the end of a chat's address names (menuWork.ts chatTail). */
export function talkOfTail(tail: string): TalkAt | null {
  const [path = '', query = ''] = tail.split('?');
  return talkAt(`/ai${path}`, Object.fromEntries(new URLSearchParams(query)));
}
