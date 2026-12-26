// The words in a new conversation tile's box: kept in memory (never stored) by the tile and its computer, so another Board, another
// page, a reload of the tile or a computer that stops never costs the person what they typed. They go when they are emptied, when the
// tile becomes its chat, and when the account goes; a full reload of the Hub empties them, as it does New chat's (pages/ai/new/draftKeep.ts).
import { onBump } from '@core';

export interface KeptWords {
  /** What the box holds. */
  readonly draft: string;
  /** The words a start of this tile took, while how it ended is not known; null: none. */
  readonly sent: string | null;
}

const NONE: KeptWords = { draft: '', sent: null };
/** Tile id, then computer id: a tile from before that finds another computer never carries the words over to it. */
const kept = new Map<string, Map<string, KeptWords>>();
onBump((reason) => { if (reason !== 'switch' && reason !== 'fallback') kept.clear(); });

export const wordsOf = (tile: string, computer: string): KeptWords => kept.get(tile)?.get(computer) ?? NONE;

/** Keeps what the box holds now. A tile without an id (none on a Board) keeps nothing. */
export function keepWords(tile: string, computer: string, words: KeptWords): void {
  if (!tile) return;
  const of = kept.get(tile) ?? new Map<string, KeptWords>();
  if (words.draft === '' && words.sent === null) of.delete(computer); else of.set(computer, words);
  if (of.size > 0) kept.set(tile, of); else kept.delete(tile);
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
