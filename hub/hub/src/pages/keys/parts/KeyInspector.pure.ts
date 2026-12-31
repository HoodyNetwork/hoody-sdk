// The key inspector's state tones and lineage type (split out of KeyInspector.tsx so the terminal build shares them;
// KeyInspector.tsx re-exports both).
import type { Tone } from '@kit';
import type { Key, KeyShown } from '../types';

/** Who made a key and which keys it made: `parent` when the maker is in the list read, `parentHidden` when the
 *  key names a maker the list does not show (another realm's view, or deleted). */
export interface Lineage {
  parent: Key | null;
  parentHidden: boolean;
  children: Key[];
  /** The key made others, in any realm (or the list is cut and cannot say): they stop with it. */
  madeStop?: boolean;
  /** The way to the key that stops this one (KeyOff.by): opens it, or shows every realm when it is not listed in this one.
   *  Where that key was deleted, the way on instead: the form for a new key. */
  toMaker?: { label: string; onPress: () => void };
}

/** Every key made with key `id`, and with those keys, in the whole list: the server refuses them all once `id` is paused, has
 *  ended or is gone. */
export function madeUnder(all: readonly Key[], id: string): Key[] {
  const seen = new Set([id]);
  const out: Key[] = [];
  for (const at of seen) for (const k of all) if (k.madeBy === at && !seen.has(k.id)) { seen.add(k.id); out.push(k); }
  return out;
}

export const STATE_TONE: Record<KeyShown, Tone> = {
  active: "ok",
  paused: "neutral",
  expired: "danger",
  off: "danger",
};
