// What somebody is writing in an answer field, per card: it is still there after a look at a Bot's page or another tab of the
// right frame, and back, and gone with the account (data.ts dropDecks). A reload of the tab finds the answer to a card again
// (core/words.ts), but not the first questions of a Feed, which begin anew then, nor words about one result. What is written in
// Settings needs no such place: it is saved when one leaves its field.
import { capture, words } from '@core';
import type { Making } from './types';

const typed = new Map<string, string>();
/** The cards whose words of before a reload were looked for: once each. */
const looked = new Set<string>();
const placeOf = (card: string): string => `feed:${card}`;
const listeners = new Set<() => void>();
export function watchTyped(tell: () => void): () => void {
  listeners.add(tell);
  return () => { listeners.delete(tell); };
}

/** The first answer determines the follow-up questions. They share a prefix so Start over can also clear words left behind by Back. */
export const beginPrefix = (key: string, bot: string): string => `begin/${JSON.stringify([key, bot])}/`;

/** Whether anything is written there. A field that was emptied again, or opened and left empty, holds nothing. */
export const isWritten = (prefix: string): boolean => [...typed].some(([key, value]) => key.startsWith(prefix) && value.trim() !== '');

/** Takes away what is written there. The answer brings it back; null: there was nothing. */
export function takeTyped(prefix: string): (() => void) | null {
  const had = isWritten(prefix);
  const saved = [...typed].filter(([key]) => key.startsWith(prefix));
  for (const [key] of saved) keepTyped(key, null);
  return had ? () => { for (const [key, value] of saved) keepTyped(key, value); } : null;
}
/** Which result of a finished card the open field is about: its number. */
const about = new Map<string, number>();
/** Words about a result, by its card and number. They stay when the field is closed, until they were sent. */
const aside = new Map<string, string>();
const nameOf = (card: string, point: number): string => JSON.stringify([card, point]);

export function typedFor(card: string): string | null {
  if (!looked.has(card)) {
    looked.add(card);
    const back = typed.has(card) ? undefined : words.wordsKept(capture().account, placeOf(card))?.words;
    if (back) typed.set(card, back);
  }
  return typed.get(card) ?? null;
}
export const typedAbout = (card: string): number | undefined => about.get(card);
/** null: closed or sent, nothing is kept. `point`: the result the words are about. */
export function keepTyped(card: string, text: string | null, point?: number): void {
  about.delete(card);
  if (text === null) typed.delete(card);
  else typed.set(card, text);
  looked.add(card);
  words.keepWords(capture().account, placeOf(card), point === undefined && !card.startsWith('begin/') ? text ?? '' : '');
  if (card.startsWith('begin/')) for (const tell of listeners) tell();
  if (text === null || point === undefined) return;
  about.set(card, point);
  aside.set(nameOf(card, point), text);
}
/** The field about this result opens, with the words begun there before. */
export const openTyped = (card: string, point: number): void => keepTyped(card, aside.get(nameOf(card, point)) ?? '', point);
/** The words are on their way: here they stay until they were taken, and a reload does not find them. Changed after that: `keepTyped` again. */
export const onTheirWay = (card: string): void => words.dropWords(capture().account, placeOf(card));
/** The words were taken: nothing of them is kept. */
export function sentTyped(card: string): void {
  const point = about.get(card);
  if (point !== undefined) aside.delete(nameOf(card, point));
  keepTyped(card, null);
}

/** Words to the Bot about what it is making, by Feed. `making`: that thing as it was when they were begun, for it can be finished or be
 *  another one by now. `place`: where in the line its card stands. `sent`: the press that sent these very words, as long as nobody
 *  knows what became of it: they go out with the same key again. `known`: the words that were told before that press. */
export interface Begun { text: string; making: Making; place: number; sent?: { key: string; known: readonly string[] } }
const begun = new Map<string, Begun>();
export const begunFor = (feed: string): Begun | null => begun.get(feed) ?? null;
export function keepBegun(feed: string, now: Begun | null): void {
  if (now === null) begun.delete(feed);
  else begun.set(feed, now);
}

/** The cards whose sheet has come closer to its gap: it does so once. */
const closer = new Set<string>();
export const isCloser = (card: string): boolean => closer.has(card);
export const noteCloser = (card: string): void => { closer.add(card); };

/** What was last seen of the thing a Bot is making, by Feed, with its number: for a while the agent may not name it, also when it
 *  starts anew, and the page goes on showing it as long as the number is the same. */
export interface Half { point: number; kind: NonNullable<Making['show']>['kind']; text: string }
const halves = new Map<string, Half>();
export const halfOf = (feed: string, point: number): Half | null => {
  const half = halves.get(feed);
  return half?.point === point ? half : null;
};
export const keepHalf = (feed: string, half: Half): void => { halves.set(feed, half); };

export function forgetTyped(): void {
  for (const kept of [typed, looked, about, aside, begun, closer, halves]) kept.clear();
}

/** What is written on the Map lies here too, by its question behind one name per Feed. This gives the question begun last. */
export const typedLast = (name: string): string | undefined => [...typed.keys()].findLast((k) => k.startsWith(name))?.slice(name.length);
