// What a person has typed to a Bot and not sent, per Bot: closing the Bot, another tab of it or another page keeps it, and so
// does a reload of this tab (core/words.ts). It goes with the message once sent and when the account goes (as ask/drafts.ts).
// The files of a draft are kept in memory alone (add/boxFiles.ts), under the same key; the browser asks before it closes over them.
import { useCallback, useEffect, useLayoutEffect, useSyncExternalStore } from 'react';
import { capture, onBump, useCore, words as stored } from '@core';
import { mentionsKept } from '@kit/mention/mention.kept';
import { ownWords } from '../mention/links';
import { dropBox, filesHeld } from './add/boxFiles';
import type { SayDropped } from './data';

/** What did not go: its words, and its files as one key (Say). */
export interface Unsent { words: string; files: string }
/** Why the last message to a Bot did not go. */
export type SayRefusal = { unsent: Unsent } & (
  { t: 'failed'; error: unknown; code?: string; status?: number; details?: unknown } | { t: 'notSent' } | { t: 'dropped'; dropped: SayDropped });

const drafts = new Map<string, string>();
/** The words of a message to that Bot whose answer was lost, until it is known: it can be found after the box came back. */
const unknown = new Map<string, string>();
/** Beside the draft it left there: the refusal can come while the box is closed (another tab of the Bot), and is said when it is back. */
const refused = new Map<string, SayRefusal>();
const listeners = new Set<() => void>();
const changed = (): void => { for (const l of [...listeners]) l(); };
const subscribe = (fn: () => void): (() => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

onBump((reason) => {
  if (reason === 'switch' || reason === 'fallback') return;
  drafts.clear();
  unknown.clear();
  refused.clear();
  looked.clear();
  changed();
});

/** The Bots whose words of before a reload were looked for: once each, from then on the drafts here count. */
const looked = new Set<string>();
/** The name a Bot's box gives its mentions (Say). */
const mentionsOf = (key: string): string => `bot|${key}`;
/** Whose words, and where they stand; null: no uid, so nothing tells this Bot from a later one of its name, and nothing is stored. */
function rowOf(key: string): { who: string; place: string } | null {
  const at = key.indexOf('|');
  const bot = key.slice(at + 1);
  return at > 0 && bot.split('~').length === 2 ? { who: key.slice(0, at), place: `bot:${bot}` } : null;
}
/** `sending`: a message with just these words is on its way, or nobody knows whether it arrived. */
function store(key: string): void {
  const row = rowOf(key);
  // An answer that comes after the sign-out writes nothing.
  if (!row || capture().account !== row.who) return;
  const text = drafts.get(key) ?? '';
  stored.keepWords(row.who, row.place, mentionsKept.leaving(mentionsOf(key), text), { sending: text !== '' && unknown.get(key) === text.trim() });
}
mentionsKept.subscribe(() => { for (const [key, text] of drafts) if (text.includes('@')) store(key); });

/** The draft as it stands, a reload's included. Words that were on their way are known as such again: they leave the box once their
 *  message is found. */
function draftOf(key: string): string {
  const here = drafts.get(key);
  if (here !== undefined || looked.has(key)) return here ?? '';
  looked.add(key);
  const row = rowOf(key);
  const back = row && stored.wordsKept(row.who, row.place);
  if (!row || !back || back.words === '') return '';
  const text = ownWords(back.words);
  drafts.set(key, text);
  if (back.sending) unknown.set(key, text.trim());
  // This is read while the box is drawn: what the words mention is told to its listeners right after.
  queueMicrotask(() => { mentionsKept.signIn(row.who); mentionsKept.takenBack(mentionsOf(key), back.words, text, ''); });
  return text;
}

const set = (key: string, text: string): void => {
  looked.add(key);
  if (text === '') drafts.delete(key); else drafts.set(key, text);
  store(key);
  changed();
};

/** Whether words or files stand in any Bot's box: the terminal asks before it closes the Hub (term/shell/Prompts). A realm switch keeps
 *  them, so this is no switch guard. */
export const sayDraftHeld = (): boolean => filesHeld() || [...drafts.values()].some((v) => v.trim() !== '');

const draftKey = (account: string | null | undefined, botKey: string, uid: string): string => `${account ?? ''}|${uid ? `${botKey.split('~')[0] ?? ''}~${uid}` : botKey}`;
/** The key of a Bot's words, and of the files beside them (add/useFiles.tsx). */
export const useDraftKey = (botKey: string, uid: string): string => draftKey(useCore().account, botKey, uid);

/** Lets go of a deleted Bot's words: no box can show them again, and the terminal would ask about them each time it closes. */
export function useDropDraft(): (botKey: string, uid: string) => void {
  const { account } = useCore();
  return useCallback((botKey, uid) => {
    const key = draftKey(account, botKey, uid);
    unknown.delete(key);
    refused.delete(key);
    dropBox(key);
    set(key, '');
  }, [account]);
}

/** Puts `words` into a Bot's draft, under what stands there, never over it, and not twice (as lines of their own). Also while no box of
 *  that Bot is on screen: it shows them when it is back. */
export function useJoinDraft(botKey: string, uid: string): (words: string) => void {
  const key = useDraftKey(botKey, uid);
  return useCallback((words: string) => joinAt(key, words), [key]);
}
function joinAt(key: string, words: string): void {
  const has = draftOf(key).trimEnd();
  if (has.trim() === '') set(key, words);
  else if (!`\n\n${has.trim()}\n\n`.includes(`\n\n${words.trim()}\n\n`)) set(key, `${has}\n\n${words}`);
}
/** The same for a page that is no part of the Bot's own (leave.ts). */
export const joinDraft = (account: string | null | undefined, botKey: string, uid: string, words: string): void => {
  const key = draftKey(account, botKey, uid);
  // They come with the list of what they mention: the box shows the words, and its own mentions know the rest.
  mentionsKept.signIn(account ?? '');
  joinAt(key, mentionsKept.takenBack(mentionsOf(key), words, ownWords(words).trim(), draftOf(key)));
};

/** One Bot's draft, of this account. A Bot is its computer and its uid, so another Bot made later under the same name never gets the words.
 *  Without a uid (an older agent) nothing tells the two apart: its draft goes when its box closes. */
export function useSayDraft(botKey: string, uid: string) {
  const key = useDraftKey(botKey, uid);
  const text = useSyncExternalStore(subscribe, () => draftOf(key));
  const refusal = useSyncExternalStore(subscribe, () => refused.get(key) ?? null);
  const setRefusal = useCallback((r: SayRefusal | null) => {
    if (r !== null) refused.set(key, r); else if (!refused.delete(key)) return;
    changed();
  }, [key]);
  // A box that opens on other words, or on none, says nothing of a message that is not in it any more.
  useLayoutEffect(() => {
    const r = refused.get(key);
    if (r && (r.unsent.words === '' || r.unsent.words !== (drafts.get(key) ?? '').trim())) setRefusal(null);
  }, [key, setRefusal]);
  useEffect(() => (uid ? undefined : () => { drafts.delete(key); unknown.delete(key); refused.delete(key); }), [key, uid]);
  const setText = useCallback((v: string) => set(key, v), [key]);
  /** `words` were sent, and nobody knows yet whether they arrived (Check again finds out). null: the message nobody knows of is
   *  not the box's own, or is not asked for any more, so finding one takes nothing out of the box. */
  const unsure = useCallback((words: string | null) => { if (words === null) unknown.delete(key); else unknown.set(key, words); store(key); }, [key]);
  /** `words` arrived (those of `unsure`, when left out). Anything typed since is kept: the box is emptied only while it still
   *  holds them, and of words put in under them only those stay. */
  const arrived = useCallback((words = unknown.get(key)) => {
    unknown.delete(key);
    // `words` are trimmed, the draft is as it was typed.
    const here = (drafts.get(key) ?? '').trimStart();
    if (words !== undefined && here.trim() === words) set(key, '');
    else if (words && here.startsWith(`${words}\n\n`)) set(key, here.slice(words.length + 2));
    else store(key);
  }, [key]);
  /** What the draft holds at this moment, also for a caller whose box was closed since. */
  const now = useCallback(() => drafts.get(key) ?? '', [key]);
  /** Whether it still holds the words of `unsure`, and no others. */
  const stillThose = useCallback(() => (drafts.get(key) ?? '').trim() === unknown.get(key), [key]);
  return { text, setText, now, unsure, stillThose, arrived, refusal, setRefusal };
}
