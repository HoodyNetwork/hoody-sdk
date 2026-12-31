// What the person wrote in New Bot, on its way to the new Bot as its first message. The window leaves it here once the Bot is
// made; the Bot's own message box (parts/Say.tsx) takes it and sends it, so there is one way a message goes out, one lock and one
// notice. Until it is known to have arrived this tab keeps it too (core/handoff.ts: half an hour, gone at sign-out), so a reload in
// between loses nothing: words that never went out go out then, and words that were on their way stand in the box again while the Bot
// is asked for them.
//
// It is never read twice: every send of it carries the same key, made of the Bot's own id, and the agent takes a key once.
import { useEffect, useSyncExternalStore } from 'react';
import { capture, handoff, onBump, type Handoff } from '@core';
import { links } from './links';
import { parseBotKey } from './logic';

export interface FirstWords {
  readonly words: string;
  /** When it was left here (epoch ms). */
  readonly at: number;
  /** `waits`: the box sends it as soon as it can. `out`: it was sent, and has not been told as arrived. */
  readonly state: 'waits' | 'out';
  /** Found again after a reload, on its way before it: the box takes the words back (firstWordsTaken). */
  readonly back?: true;
  /** Written on another page for a Bot that was there already (leaveWords): it goes under a key of its own. */
  readonly later?: true;
}

/** The agent knows a key for a day: later than this a repeat could be read as a second message, so none is offered. */
const KEY_KEPT_MS = 23 * 3600_000;

const held = new Map<string, FirstWords>();
const listeners = new Set<() => void>();
const show = (botKey: string, next: FirstWords | null): void => {
  if (next) held.set(botKey, next); else if (!held.delete(botKey)) return;
  for (const l of [...listeners]) l();
};
const subscribe = (fn: () => void): (() => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** What this tab keeps of them. */
const kept = (botKey: string): Handoff | null => {
  const h = handoff.handoffAtOrigin(parseBotKey(botKey)?.computerId, links.item(botKey));
  return h?.draft?.kind === 'firstWords' && h.draft.botKey === botKey ? h : null;
};
const put = (botKey: string, next: FirstWords | null): void => {
  show(botKey, next);
  const at = parseBotKey(botKey);
  if (!at) return;
  if (next === null) {
    if (kept(botKey)) handoff.removeHandoff(at.computerId);
    return;
  }
  const { account, realm, gen } = capture();
  // Not kept (no storage): they are still in memory, as before.
  handoff.writeHandoff({
    v: 1, id: handoff.newHandoffId(), at: next.at, scope: { account: account ?? '', realm, computer: at.computerId, gen, boot: '' },
    origin: { page: 'bots', href: links.item(botKey), label: at.id, focus: '' }, target: { computer: at.computerId, name: '' }, dest: 'connect',
    draft: { kind: 'firstWords', botKey, words: next.words, sent: next.state === 'out', ...(next.later ? { later: true } : {}) },
  });
};
const findAgain = (botKey: string): void => {
  if (held.has(botKey)) return;
  const h = kept(botKey);
  if (h?.draft?.kind !== 'firstWords') return;
  show(botKey, { words: h.draft.words, at: h.at, ...(h.draft.sent ? { state: 'out', back: true } : { state: 'waits' }), ...(h.draft.later ? { later: true } : {}) });
};

// Memory only: what the tab keeps is the account's own, and goes at its sign-out.
onBump((reason) => {
  if (reason === 'switch' || reason === 'fallback') return;
  for (const key of [...held.keys()]) show(key, null);
});

/** The Bot is made: these are its first words. Nothing written, nothing sent. */
export const leaveFirstWords = (botKey: string, words: string): void => {
  if (words.trim() !== '') put(botKey, { words: words.trim(), at: Date.now(), state: 'waits' });
};
/** Written on another page (Home) for a Bot that is there: its chat sends them when it opens. False: the ones before are not known to
 *  have arrived yet, and nothing was taken; two at a time could not be told apart after a reload. */
export const leaveWords = (botKey: string, words: string): boolean => {
  findAgain(botKey);
  if (words.trim() === '' || held.has(botKey)) return false;
  put(botKey, { words: words.trim(), at: Date.now(), state: 'waits', later: true });
  return true;
};
const later = (now: FirstWords) => (now.later ? { later: true as const } : {});
/** It goes out now. */
export const firstWordsOut = (botKey: string): void => {
  const now = held.get(botKey);
  if (now) put(botKey, { words: now.words, at: now.at, state: 'out', ...later(now) });
};
/** The person asked for it again: the box sends it as soon as the last send is let go. */
export const firstWordsAgain = (botKey: string): void => {
  const now = held.get(botKey);
  if (now) put(botKey, { words: now.words, at: now.at, state: 'waits', ...later(now) });
};
/** The box has taken the words back that were found after a reload. */
export const firstWordsTaken = (botKey: string): void => {
  const now = held.get(botKey);
  if (now?.back) show(botKey, { words: now.words, at: now.at, state: now.state, ...later(now) });
};
/** It arrived, or is not followed any more: the same words written later are a message of their own. */
export const firstWordsDone = (botKey: string): void => put(botKey, null);

export const useFirstWords = (botKey: string): FirstWords | null => {
  useEffect(() => findAgain(botKey), [botKey]);
  return useSyncExternalStore(subscribe, () => held.get(botKey) ?? null);
};

/** The key every send of it carries; undefined where none is safe: a Bot that names no id of its own, or a day later. A new Bot has one
 *  first message; of those written later each has its own key, or the agent would take the second one for the first again. */
export const firstWordsKey = (first: FirstWords | null, uid: string): string | undefined =>
  first && uid !== '' && Date.now() - first.at < KEY_KEPT_MS ? (first.later ? `hub-later-${uid}-${first.at}` : `hub-first-${uid}`) : undefined;
