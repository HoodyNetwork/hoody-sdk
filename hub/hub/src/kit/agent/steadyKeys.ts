// steadyKeys: one element for one thing said, however often its source names it anew. A turn is first drawn from what this page saw
// (its own keys), and a moment after its end from the saved record (other keys). Drawn by those keys the whole turn would leave the
// page and come again in the same frame: a blink, a lost text selection, opened steps closed again. Here the copy that takes the place
// of a turn that has just gone takes over its elements. Only the drawing: every action still goes by the block's own key.
// Pure: `steadyTurns` reads what was drawn last and what comes now; the view keeps the result.
import type { ConvBlock } from './source';

interface DrawnBlock { key: string; draw: string; k: ConvBlock['k']; at: number | null; text: string }
interface DrawnTurn { draw: string; asked: string | null; blocks: readonly DrawnBlock[] }
/** What the view drew last. */
export type Drawn = readonly DrawnTurn[];

export interface SteadyTurn {
  /** The element's key. */
  draw: string;
  /** The turn's blocks. A time the page knew is kept where the record has none. */
  blocks: readonly ConvBlock[];
  /** Each block's element key, in the same order. */
  keys: readonly string[];
}

const textOf = (b: ConvBlock): string => ('text' in b && typeof b.text === 'string' ? b.text.trim() : '');
const atOf = (b: ConvBlock): number | null => ((b.k === 'user' || b.k === 'reply') && b.at ? b.at : null);
/** A message's text files stand written out after its words in the record. */
const sameAsk = (was: string, now: string): boolean => was === now || (was !== '' && now.startsWith(`${was}\n\n\`\`\``));
const withAt = (b: ConvBlock, at: number | null): ConvBlock => ((b.k === 'user' || b.k === 'reply') && !b.at && at ? { ...b, at } : b);

/** The turns with the keys their elements keep. `was`: what this view drew last ([] at first). */
export function steadyTurns(was: Drawn, turns: readonly (readonly ConvBlock[])[]): { turns: SteadyTurn[]; drawn: Drawn } {
  const now = new Set(turns.flatMap((x) => x.map((b) => b.key)));
  const byKey = new Map(was.flatMap((x) => x.blocks.map((b) => [b.key, { turn: x, b }] as const)));
  // The turns that went with this change: none of their messages is drawn any more.
  const gone = was.filter((x) => x.asked !== null && !x.blocks.some((b) => b.k === 'user' && now.has(b.key)));
  const used = new Set<string>();
  const usedTurns = new Set<string>();
  const out: SteadyTurn[] = [], drawn: DrawnTurn[] = [];
  /** An element key of its own: a name another block has taken over is never given twice. */
  const free = (set: Set<string>, key: string): string => {
    let k = key;
    while (set.has(k)) k += '+';
    set.add(k);
    return k;
  };
  // From the newest turn back: with the same words asked twice, the newest copy belongs to the newest turn.
  const heirs = new Map<number, DrawnTurn>();
  for (let n = turns.length - 1; n >= 0 && gone.length > 0; n -= 1) {
    const first = turns[n]?.[0];
    if (first?.k !== 'user' || byKey.has(first.key)) continue;
    const at = gone.findLastIndex((x) => sameAsk(x.asked ?? '', textOf(first)));
    if (at >= 0) heirs.set(n, gone.splice(at, 1)[0] as DrawnTurn);
  }
  turns.forEach((blocks, n) => {
    const first = blocks[0];
    if (!first) return;
    const heir = heirs.get(n);
    const turn = free(usedTurns, heir?.draw ?? byKey.get(first.key)?.turn.draw ?? first.key);
    const left = heir ? heir.blocks.filter((b) => !now.has(b.key)) : [];
    // In a turn that goes on, a reply may get its lasting name as it ends: the same words, or those and more.
    const renamed = heir ? [] : (byKey.get(first.key)?.turn.blocks ?? []).filter((b) => b.k === 'reply' && b.text !== '' && !now.has(b.key));
    const kept = blocks.map((b): DrawnBlock => {
      const same = byKey.get(b.key)?.b;
      // The n-th of its kind takes the place of the n-th of its kind.
      const i = same ? -1 : left.findIndex((x) => x.k === b.k);
      const r = same || b.k !== 'reply' ? -1 : renamed.findIndex((x) => textOf(b).startsWith(x.text));
      const from = same ?? (i >= 0 ? left.splice(i, 1)[0] : r >= 0 ? renamed.splice(r, 1)[0] : undefined);
      return { key: b.key, draw: free(used, from?.draw ?? b.key), k: b.k, at: atOf(b) ?? from?.at ?? null, text: textOf(b) };
    });
    drawn.push({ draw: turn, asked: first.k === 'user' ? textOf(first) : null, blocks: kept });
    out.push({ draw: turn, blocks: blocks.map((b, i) => withAt(b, kept[i]?.at ?? null)), keys: kept.map((b) => b.draw) });
  });
  return { turns: out, drawn };
}
