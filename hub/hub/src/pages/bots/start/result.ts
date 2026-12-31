// What a finished chat said last, for its row. The chat list does not carry it, so the chat's record is asked: a plain read, which
// neither opens the chat nor counts as having seen it. Never the whole record: first how many turns it has (a cursor past the end
// answers the number and no turn), then the last turn alone. An answer over its limit is stopped while it arrives, and the row
// then says only that the turn finished. Read once per finished turn, only for the rows that are drawn, two chats at a time.
import { api, defineRoute, onBump } from '@core';
import { transcriptReply } from '@ask/io';
import { replyBody } from '@kit/agent/messageText';
import { useEffect, useState } from 'react';
import { liveTarget } from '../../ai/liveTarget';
import type { Work, WorkItem } from './useWork';

const PATH = '/sessions/:id/transcript';
const KIB = 1024;
export const resultRoutes = {
  count: defineRoute({ method: 'GET', path: PATH, scope: 'agent', query: ['after_turn'], maxBytes: 256 * KIB, timeoutMs: 20_000 }),
  last: defineRoute({ method: 'GET', path: PATH, scope: 'agent', query: ['after_turn'], maxBytes: 1024 * KIB, timeoutMs: 20_000 }),
} as const;
/** Past the end of any chat: the agent takes it down to the number of turns there are. */
const PAST_END = 1_000_000_000;

/** The words by chat and turn; '' = it said nothing, or it could not be read. */
const said = new Map<string, string>();
const MOST = 60;
onBump(() => said.clear());

/** The first sentences of an answer as one plain line: its signs for headings, lists, links and code are left out. */
export function plainLine(text: string): string {
  const line = text
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(#{1,6}|[-*+]|\d+\.|>)\s+/gm, '')
    .replace(/[*_`]{1,3}(\S[^*_`]*)[*_`]{1,3}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return line.length > 240 ? `${line.slice(0, 239).trimEnd()}…` : line;
}

type Read = (route: (typeof resultRoutes)[keyof typeof resultRoutes], afterTurn: number) => Promise<unknown>;

/** The last turn's answer, through two small reads, without the agent's own closing line about one that was stopped or failed. */
export async function lastWords(read: Read): Promise<string> {
  const counted = await read(resultRoutes.count, PAST_END) as { turns_total?: unknown } | null;
  const total = counted?.turns_total;
  if (typeof total !== 'number' || !Number.isInteger(total) || total < 1) return '';
  return plainLine(replyBody(transcriptReply(await read(resultRoutes.last, total - 1))).text);
}

const AT_ONCE = 2;
let busy = 0;
const waiting: (() => void)[] = [];
async function inTurn<T>(run: () => Promise<T>): Promise<T> {
  if (busy >= AT_ONCE) await new Promise<void>((go) => { waiting.push(go); }); else busy++;
  // A place that is given on is never free in between.
  try { return await run(); } finally { const next = waiting.shift(); if (next) next(); else busy--; }
}

/** undefined: being read. */
export function useResult(item: WorkItem, work: Work): string | undefined {
  const chat = item.said ? undefined : item.chat;
  const key = chat ? `${item.id}@${item.at}` : '';
  const target = chat ? work.targetOf(chat.computer ?? '') : null;
  const ready = target !== null;
  const [, drawn] = useState(0);
  useEffect(() => {
    if (!chat || !target || said.has(key)) return undefined;
    let here = true;
    const read: Read = (route, afterTurn) => api(route, { target: liveTarget(target), realm: chat.realm, params: { id: chat.sid }, query: { after_turn: afterTurn } });
    void inTurn(async () => (here ? lastWords(read) : '')).catch(() => '').then((words) => {
      if (!here) return;
      if (said.size >= MOST) said.clear();
      said.set(key, words);
      drawn((n) => n + 1);
    });
    return () => { here = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` names the chat and its turn, `ready` that its computer is known
  }, [key, ready]);
  if (!chat) return item.line;
  const words = said.get(key);
  return words === undefined ? undefined : words || item.line;
}
