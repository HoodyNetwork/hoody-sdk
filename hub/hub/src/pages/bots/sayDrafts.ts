// What a person has typed to a Bot and not sent, per Bot: closing the Bot, another tab of it or another page keeps it. In memory
// only, never stored: it goes with the message once sent, when the account goes (as ask/drafts.ts) and when the Hub closes.
// Files of a draft are not kept (megabytes, and wiped on purpose when the page changes: Say).
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { onBump, useCore } from '@core';

const drafts = new Map<string, string>();
/** The words of a message to that Bot whose answer was lost, until it is known: it can be found after the box came back. */
const unknown = new Map<string, string>();
const listeners = new Set<() => void>();
const changed = (): void => { for (const l of [...listeners]) l(); };
const subscribe = (fn: () => void): (() => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

onBump((reason) => {
  if (reason === 'switch' || reason === 'fallback') return;
  drafts.clear();
  unknown.clear();
  changed();
});

const set = (key: string, text: string): void => {
  if (text === '') drafts.delete(key); else drafts.set(key, text);
  changed();
};

/** One Bot's draft, of this account. A Bot is its computer and its uid, so another Bot made later under the same name never gets the words.
 *  Without a uid (an older agent) nothing tells the two apart: its draft goes when its box closes. */
export function useSayDraft(botKey: string, uid: string) {
  const { account } = useCore();
  const key = `${account ?? ''}|${uid ? `${botKey.split('~')[0] ?? ''}~${uid}` : botKey}`;
  const text = useSyncExternalStore(subscribe, () => drafts.get(key) ?? '');
  useEffect(() => (uid ? undefined : () => { drafts.delete(key); unknown.delete(key); }), [key, uid]);
  const setText = useCallback((v: string) => set(key, v), [key]);
  /** `words` were sent, and nobody knows yet whether they arrived (Check again finds out). */
  const unsure = useCallback((words: string) => { unknown.set(key, words); }, [key]);
  /** `words` arrived (those of `unsure`, when left out). Anything typed since is kept: the box is emptied only while it still
   *  holds them. */
  const arrived = useCallback((words = unknown.get(key)) => {
    unknown.delete(key);
    if (words !== undefined && (drafts.get(key) ?? '').trim() === words) set(key, '');
  }, [key]);
  return { text, setText, unsure, arrived };
}
