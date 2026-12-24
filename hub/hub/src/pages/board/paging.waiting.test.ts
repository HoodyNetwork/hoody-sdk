// Vitest: the rule that hides tiles (offScreen) and the Waiting control's next tile (nextWaiting), and showSlot. Over
// a matrix of Board areas around the lines that decide paging (240 and 492 px wide, 160, 168 and 332 px high), tile
// counts 1 to 8, every active tile and a maximised one: Show from any active tile brings each waiting tile out of sight
// on screen in turn, the one it names on screen once shown.
import { describe, expect, it } from 'vitest';
import { boardSlots, freshRealm, addTile, isRefusal, showSlot, type Board, type TileRef } from './model/boards';
import { boardPages, pageCapacity, readingOrder } from './model/geom';
import { nextWaiting, offScreen, overflowsAt } from './paging';
import { setRatio } from './model/tree';

const term = (session: number): TileRef => ({ project: 'p', computer: 'c', program: 'terminal', session });
let n = 0;
const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
function board(count: number): Board {
  let b = freshRealm(rand).boards[0] as Board;
  for (let i = 1; i <= count; i++) {
    const r = addTile(b, term(i), rand);
    if (isRefusal(r)) throw new Error(r.refused);
    b = r.board;
  }
  return b;
}
/** What BoardView hides at a w x h area (not a phone), as it computes it. */
function hiddenAt(b: Board, w: number, h: number): Set<string> {
  const overflows = overflowsAt(b, w, h);
  const capacity = pageCapacity(w, h);
  const single = overflows && capacity === 1;
  const paging = overflows && !single && !b.max ? boardPages(b.layout, b.active, capacity, w, h) : null;
  const shown = single ? b.active : b.max;
  return offScreen(readingOrder(b.layout), shown ?? null, paging ? paging.slots : null);
}

describe('offScreen', () => {
  it('behind the one tile shown, off the page, or nothing', () => {
    expect([...offScreen(['a', 'b', 'c'], 'b', null)]).toEqual(['a', 'c']);
    expect([...offScreen(['a', 'b', 'c'], null, ['a', 'b'])]).toEqual(['c']);
    expect([...offScreen(['a', 'b', 'c'], null, null)]).toEqual([]);
  });
});

describe('nextWaiting', () => {
  it('the first waiting tile out of sight after the active one, wrapping; none when all are on screen', () => {
    const order = ['a', 'b', 'c', 'd'];
    expect(nextWaiting(order, 'a', new Set(['c', 'd']), new Set(['c', 'd']))).toBe('c');
    expect(nextWaiting(order, 'c', new Set(['a', 'c', 'd']), new Set(['a', 'd']))).toBe('d');
    expect(nextWaiting(order, 'd', new Set(['a', 'b']), new Set(['a', 'b']))).toBe('a');
    expect(nextWaiting(order, 'a', new Set(['b']), new Set(['c']))).toBeUndefined();
    expect(nextWaiting(order, 'gone', new Set(['a']), new Set(['a']))).toBe('a');
  });
});

describe('showSlot', () => {
  it('the slot active, a maximise moved to it; unknown slots are refused', () => {
    const b = board(3);
    const [x, , z] = boardSlots(b) as [string, string, string];
    const maxed = { ...b, max: x, active: x };
    expect(showSlot(maxed, z)).toEqual({ ...maxed, max: z, active: z });
    expect(showSlot({ ...b, active: x, max: null }, z)).toEqual({ ...b, active: z, max: null });
    // Maximised but another tile active (a focus that kept the maximise): the maximise follows to the shown one.
    expect(showSlot({ ...b, active: z, max: x }, z)).toEqual({ ...b, active: z, max: z });
    expect(showSlot({ ...b, active: z, max: null }, z)).toEqual({ ...b, active: z, max: null });
    expect(showSlot(b, 'nope')).toEqual({ refused: 'NOT_FOUND' });
  });
});

describe('every waiting tile out of sight is reached by Show, at every size', () => {
  const widths = [230, 239, 240, 248, 480, 491, 492, 500, 760, 1000, 1400];
  const heights = [150, 159, 168, 175, 300, 331, 332, 340, 600, 900];
  it('a matrix of areas, counts, active and maximised tiles, even and uneven layouts', () => {
    let cases = 0;
    for (let count = 1; count <= 8; count++) {
      const base = board(count);
      const order = readingOrder(base.layout);
      const layouts = [base.layout, count >= 2 ? setRatio(base.layout, [], 0.2) : base.layout];
      for (const layout of layouts) {
        for (const active of order) {
          for (const max of [null, order[0] ?? null]) {
            const b: Board = { ...base, layout, active, max };
            for (const w of widths) {
              for (const h of heights) {
                // Every tile waits: the hardest case for Show.
                const waiting = new Set(order);
                let cur = b;
                const seen = new Set<string>();
                const off0 = hiddenAt(cur, w, h);
                for (let k = 0; k < order.length * 2; k++) {
                  const off = hiddenAt(cur, w, h);
                  const next = nextWaiting(order, cur.active, waiting, off);
                  if (!next) break;
                  const r = showSlot(cur, next);
                  if (isRefusal(r)) throw new Error('refused');
                  cur = r;
                  // Once shown, it is on screen (with the rest of its page).
                  const now = hiddenAt(cur, w, h);
                  expect(now.has(next), `count ${count} ${w}x${h} show ${next}`).toBe(false);
                  for (const s of order) if (!now.has(s)) seen.add(s);
                }
                for (const s of off0) expect(seen.has(s), `count ${count} ${w}x${h} active ${active} max ${String(max)}: ${s} never reached`).toBe(true);
                cases++;
              }
            }
          }
        }
      }
    }
    expect(cases).toBeGreaterThan(1000);
  });
});
