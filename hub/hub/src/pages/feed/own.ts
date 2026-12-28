// What somebody is writing in "In my words", per card: it is still there after a look at a Bot's page or another tab of the
// right frame, and back. In this tab's memory only, and gone with the account (data.ts dropDecks). What is written in Settings
// needs no such place: it is saved when one leaves its field.
import type { Making } from './types';

const typed = new Map<string, string>();
/** Which result of a finished card the open field is about: its number. */
const about = new Map<string, number>();
/** Words about a result, by its card and number. They stay when the field is closed, until they were sent. */
const aside = new Map<string, string>();
const nameOf = (card: string, point: number): string => JSON.stringify([card, point]);

export const typedFor = (card: string): string | null => typed.get(card) ?? null;
export const typedAbout = (card: string): number | undefined => about.get(card);
/** null: closed or sent, nothing is kept. `point`: the result the words are about. */
export function keepTyped(card: string, text: string | null, point?: number): void {
  about.delete(card);
  if (text === null) {
    typed.delete(card);
    return;
  }
  typed.set(card, text);
  if (point === undefined) return;
  about.set(card, point);
  aside.set(nameOf(card, point), text);
}
/** The field about this result opens, with the words begun there before. */
export const openTyped = (card: string, point: number): void => keepTyped(card, aside.get(nameOf(card, point)) ?? '', point);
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
export function keepBegun(feed: string, words: Begun | null): void {
  if (words === null) begun.delete(feed);
  else begun.set(feed, words);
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
  for (const kept of [typed, about, aside, begun, closer, halves]) kept.clear();
}

/** What is written on the Map lies here too, by its question behind one name per Feed. This gives the question begun last. */
export const typedLast = (name: string): string | undefined => [...typed.keys()].findLast((k) => k.startsWith(name))?.slice(name.length);
