// useState for the words of a message or a task somebody writes: a reload of the tab finds them again (core/words.ts: this tab alone, by
// account, gone at sign-out). They are never sent by themselves.
//   - On a page they also stand there after a look at another page.
//   - `form`: in a window or a form that asks before it lets go of them. Leaving it is an answer: they stay over a reload, no longer.
//   - `sending`: they are on their way, and who sends them keeps account of that: a reload does not offer them a second time.
//   - Only for words a person writes to somebody. Never for a password, a key, a command or anything else that may be a secret.
import { useCore, words as stored } from '@core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { mentionsKept } from './mention/mention.kept';
import { mentionsUnpacked } from './mention/mention.pure';

type Next = string | ((now: string) => string);
export interface KeptWordsOptions {
  /** Stands there when nothing was written; by itself it is not kept. */
  start?: string;
  /** `start` was written elsewhere a moment ago: it counts, not what a reload left here. */
  fresh?: boolean;
  /** false: such a window, closed for now. What a reload left is still found by its next opening, and nothing is written. */
  form?: boolean;
  sending?: boolean;
  /** The name of the box's own mentions (useMentionHost `draft`): what "@" names comes back with the words. */
  mentions?: string | undefined;
}

/** The row itself, for a box that keeps its words in a place of its own (pages/askhere/kept.ts). `mentions` as above. */
export const keptRow = {
  put(account: string | null | undefined, place: string, text: string, { mentions, sending = false }: { mentions?: string | undefined; sending?: boolean } = {}): void {
    stored.keepWords(account, place, mentions === undefined ? text : mentionsKept.leaving(mentions, text), { sending });
  },
  /** What a reload left there. It may be read while the box is drawn: what the words mention is told to its listeners right after. */
  back(account: string | null | undefined, place: string, mentions?: string): { text: string; sending: boolean } | null {
    const row = stored.wordsKept(account, place);
    if (!row || row.words === '') return null;
    const { words, rest, list } = mentionsUnpacked(row.words), text = words + rest;
    if (mentions !== undefined && list.length > 0) queueMicrotask(() => { mentionsKept.signIn(account ?? ''); mentionsKept.takenBack(mentions, row.words, text, ''); });
    return { text, sending: row.sending };
  },
  /** A pick is known only after its text stands in the box: put the row again then. */
  onPick: (tell: () => void): (() => void) => mentionsKept.subscribe(tell),
};

/** `place` names the box, the same after a reload; null: nothing is kept. */
export function useKeptWords(place: string | null, { start = '', fresh = false, form, sending = false, mentions }: KeptWordsOptions = {}): [string, (next: Next) => void] {
  const { account } = useCore();
  const at = `${account ?? ''}|${place ?? ''}`;
  const back = (): string => (place === null || fresh ? null : keptRow.back(account, place, mentions))?.text ?? start;
  const [held, setHeld] = useState(() => ({ at, text: back() }));
  // Another box, or another account: its own words.
  const here = held.at === at ? held : { at, text: back() };
  if (here !== held) setHeld(here);
  const now = useRef(here);
  now.current = here;
  const first = useRef(start);
  first.current = start;
  const out = useRef(sending);
  out.current = sending;
  // A window that stays mounted while it is closed: what is in it then is over, and nothing of it is written.
  const closed = useRef(form === false);
  closed.current = form === false;
  const keep = useCallback((text: string) => {
    if (place === null || closed.current) return;
    if (out.current || text === first.current) stored.dropWords(account, place);
    else keptRow.put(account, place, text, { mentions });
  }, [account, place, mentions]);
  const set = useCallback((next: Next) => {
    if (now.current.at !== at) return;
    const text = typeof next === 'function' ? next(now.current.text) : next;
    now.current = { at, text };
    setHeld(now.current);
    keep(text);
  }, [at, keep]);
  // On its way, or not any more. Words that only stand there are kept already.
  const was = useRef(sending);
  useEffect(() => {
    if (was.current === sending) return;
    was.current = sending;
    keep(now.current.text);
  }, [sending, keep]);
  useEffect(() => (mentions === undefined ? undefined : keptRow.onPick(() => { if (now.current.text.includes('@')) keep(now.current.text); })), [mentions, keep]);
  // A reload runs no clean-up, so only leaving takes them away.
  useEffect(() => {
    if (!form || place === null) return undefined;
    keep(now.current.text);
    return () => { stored.dropWords(account, place); };
  }, [form, place, account, keep]);
  return [here.text, set];
}
