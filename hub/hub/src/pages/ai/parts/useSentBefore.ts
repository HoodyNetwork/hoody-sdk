// The messages this person sent in the chats of one computer, for the clock in the message boxes. The chat list has the first line of every
// chat at once; the whole messages stand only in the transcripts, and a transcript is read whole. So nothing is read before the list opens
// (or Up is pressed in the empty box), then the newest chats, two at a time. A chat read once is read again only when something happened
// in it. Kept in memory, for the computer and account shown: a deleted chat leaves the chat list and takes its messages with it.
import { agent, useCore } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sentIn, type SentMessage } from '@ask/io';
import { deliveries } from '../../../kit/agent/messageText';
import { eachOnce, type SentRow } from '../../../kit/chat/before/before.pure';
import { liveTarget } from '../liveTarget';
import type { ChatRow } from './chats.logic';
import type { ChatsAt } from './data.pure';

/** So many of the newest chats are read whole. The first lines of the older ones stay, and are read whole when one is chosen. */
export const READ_CHATS = 8;
const AT_ONCE = 2;

/** `asked`: how the chat asks before it acts; null when the agent did not say, undefined while it is asked again. */
type Read = { at: number | null; sent: SentMessage[]; asked?: { strict: boolean; yolo: boolean | null } | null };

/** A chat a Bot opened holds the Bot's words, not the person's. */
const theirs = (c: Pick<ChatRow, 'bot' | 'origin'>): boolean => !c.origin && c.bot === undefined;

/** The rows as far as they are known: whole messages of the chats read, the first line of the others. */
export function sentRows(chats: readonly Pick<ChatRow, 'key' | 'title' | 'first' | 'at' | 'bot' | 'origin'>[], read: ReadonlyMap<string, Read>): SentRow[] {
  return eachOnce(chats.filter(theirs).flatMap((c): SentRow[] => {
    const where = c.title;
    const got = read.get(c.key);
    // The last message of a chat is its newest: within one chat the order is the only time there is.
    if (got) return got.sent.map((m, i) => ({ id: `${c.key}#${i}`, text: m.text, ...(m.sent ? { sent: m.sent } : {}), at: c.at, where, ...(m.files.length ? { files: m.files } : {}) })).reverse();
    const text = (c.first ?? '').trim();
    return text && deliveries(text)[0]?.sender !== 'system' ? [{ id: `${c.key}#0`, text, at: c.at, where, cut: true }] : [];
  }));
}

export interface SentBefore {
  rows: SentRow[] | undefined;
  more: boolean;
  /** Begins the slow read; asked again it goes on with what is new. */
  read: () => void;
  whole: (row: SentRow) => Promise<string | null>;
  /** The chat a row stands in, and how it asks; null until that chat was read. */
  chatOf: (row: SentRow) => { chat: ChatRow; asked: { strict: boolean; yolo: boolean | null } | null } | null;
}

export function useSentBefore(at: ChatsAt | null, chats: readonly ChatRow[] | undefined): SentBefore {
  const core = useCore();
  const place = at ? `${core.gen}|${core.account ?? ''}|${at.target.project.id}|${at.target.container.id}` : '';
  // `turn`: the last question about a chat's permission. An answer to an earlier one comes too late and is dropped.
  const kept = useRef<{ place: string; read: Map<string, Read>; turn: Map<string, number> }>({ place, read: new Map(), turn: new Map() });
  if (kept.current.place !== place) kept.current = { place, read: new Map(), turn: new Map() };
  const [, redraw] = useState(0);
  const [asked, setAsked] = useState('');
  const [reading, setReading] = useState(false);

  const one = useCallback(async (chat: Pick<ChatRow, 'key' | 'sid' | 'realm' | 'at'>): Promise<SentMessage[] | null> => {
    if (!at) return null;
    const store = kept.current;
    const target = liveTarget(at.target);
    const turn = (store.turn.get(chat.key) ?? 0) + 1;
    store.turn.set(chat.key, turn);
    const [got, rules] = await Promise.all([
      agent.sessionApi(target).turns(chat.sid, chat.realm).catch(() => null),
      agent.approvalApi(target, chat.realm).approval(chat.sid).then(agent.approvalOf, () => null),
    ]);
    if (!got?.ok || got.body === undefined || kept.current !== store) return null;
    const sent = sentIn(got.body);
    const asked = store.turn.get(chat.key) === turn ? rules && { strict: rules.strict, yolo: rules.yolo } : store.read.get(chat.key)?.asked;
    store.read.set(chat.key, { at: chat.at, sent, asked });
    redraw((n) => n + 1);
    return sent;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the place names the target
  }, [place]);

  // A chat's permission can change with nothing said in it, so each opening of the list asks for it again. Until the answer is there the
  // chat counts as not read, and nothing is repeated on an old answer.
  const askAgain = async () => {
    const store = kept.current;
    const line = (chats ?? []).filter((c) => store.read.has(c.key));
    if (!at || !line.length) return;
    const target = liveTarget(at.target);
    const turns = new Map(line.map((c) => [c.key, (store.turn.get(c.key) ?? 0) + 1]));
    for (const c of line) {
      store.turn.set(c.key, turns.get(c.key)!);
      store.read.set(c.key, { ...store.read.get(c.key)!, asked: undefined });
    }
    redraw((n) => n + 1);
    const next = async (): Promise<void> => {
      const c = line.shift();
      if (!c) return;
      const rules = await agent.approvalApi(target, c.realm).approval(c.sid).then(agent.approvalOf, () => null);
      const was = store.read.get(c.key);
      if (was && store.turn.get(c.key) === turns.get(c.key)) store.read.set(c.key, { ...was, asked: rules && { strict: rules.strict, yolo: rules.yolo } });
      if (kept.current === store) redraw((n) => n + 1);
      return next();
    };
    await Promise.all(Array.from({ length: AT_ONCE }, next));
  };

  const wanted = useMemo(() => (chats ?? []).filter(theirs).slice(0, READ_CHATS), [chats]);
  const mark = wanted.map((c) => `${c.key}@${c.at ?? ''}`).join('|');
  useEffect(() => {
    if (asked !== place || !place) return;
    const line = wanted.filter((c) => { const r = kept.current.read.get(c.key); return !r || r.at !== c.at; });
    if (!line.length) return;
    let live = true;
    setReading(true);
    const next = async (): Promise<void> => {
      const c = live ? line.shift() : undefined;
      if (!c) return;
      await one(c);
      return next();
    };
    void Promise.all(Array.from({ length: AT_ONCE }, next)).then(() => { if (live) setReading(false); });
    return () => { live = false; setReading(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `mark` names the chats and their times
  }, [asked, place, mark, one]);

  const chatOf = (row: SentRow) => chats?.find((c) => row.id.startsWith(`${c.key}#`));
  return {
    rows: chats && sentRows(chats, kept.current.read),
    more: reading,
    read: () => { setAsked(place); void askAgain(); },
    whole: async (row) => {
      const chat = chatOf(row);
      const sent = chat ? await one(chat) : null;
      return sent?.[0]?.sent ?? sent?.[0]?.text ?? null;
    },
    chatOf: (row) => {
      const chat = chatOf(row);
      const got = chat && kept.current.read.get(chat.key);
      return chat && got && got.asked !== undefined ? { chat, asked: got.asked } : null;
    },
  };
}
