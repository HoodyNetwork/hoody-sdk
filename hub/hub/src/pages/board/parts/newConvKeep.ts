// The words in a new conversation tile's box: kept by the tile and its computer, so another Board, another page, a reload of the tile
// or a computer that stops never costs the person what they typed. They go when they are emptied, when the tile becomes its chat, and
// when the account goes. A reload of the tab finds them again (core/words.ts), as New chat's (pages/ai/new/draftKeep.ts), but not the ones
// a start took: that start keeps account of them itself.
import { capture, keepsChanges, onBump, words as stored } from '@core';

export interface KeptWords {
  /** What the box holds. */
  readonly draft: string;
  /** The words a start of this tile took, while how it ended is not known; null: none. */
  readonly sent: string | null;
}

const NONE: KeptWords = { draft: '', sent: null };
/** Tile id, then computer id: a tile from before that finds another computer never carries the words over to it. */
const kept = new Map<string, Map<string, KeptWords>>();
/** The boxes whose words of before a reload were looked for: once each. */
const looked = new Set<string>();
/** The memory of this page, as a reload empties it: the tab's rows stay (also for tests). */
export function forgetWords(): void { kept.clear(); looked.clear(); }
// A session put aside or a late answer comes in the middle of writing: only the end of an account takes the words.
onBump((reason) => { if (!keepsChanges(reason)) forgetWords(); });

const placeOf = (tile: string, computer: string): string => `tile:${tile}|${computer}`;

export function wordsOf(tile: string, computer: string): KeptWords {
  const here = kept.get(tile)?.get(computer);
  const place = placeOf(tile, computer);
  if (here || !tile || looked.has(place)) return here ?? NONE;
  looked.add(place);
  const back = stored.wordsKept(capture().account, place);
  if (!back) return NONE;
  const found = { draft: back.words, sent: null };
  kept.set(tile, (kept.get(tile) ?? new Map<string, KeptWords>()).set(computer, found));
  return found;
}

/** Keeps what the box holds now. A tile without an id (none on a Board) keeps nothing. */
export function keepWords(tile: string, computer: string, words: KeptWords): void {
  if (!tile) return;
  const of = kept.get(tile) ?? new Map<string, KeptWords>();
  if (words.draft === '' && words.sent === null) of.delete(computer); else of.set(computer, words);
  if (of.size > 0) kept.set(tile, of); else kept.delete(tile);
  stored.keepWords(capture().account, placeOf(tile, computer), words.sent === null ? words.draft : wordsSince(words.sent, words.draft));
}

/** Whether this tile holds words not sent that were typed for another computer: its box here is empty, and says why. */
export const typedElsewhere = (tile: string, computer: string): boolean =>
  [...(kept.get(tile) ?? [])].some(([id, w]) => id !== computer && w.sent === null && w.draft.trim() !== '');

/** What was written since `sent` went: the text after it, or all of it when the sent words were changed; '' when nothing was. */
export function wordsSince(sent: string, now: string): string {
  if (now.trim() === '' || now.trim() === sent.trim()) return '';
  const after = now.startsWith(sent) ? now.slice(sent.length) : '';
  return /^\s/.test(after) ? after.trim() : now;
}
