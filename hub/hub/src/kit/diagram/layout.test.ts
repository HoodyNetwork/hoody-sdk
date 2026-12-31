// Vitest: where the boxes of a Diagram stand. Nothing overlaps, everything opens in sight at a size that can be read, and where
// that can't be, the map is no wider than the window and the Bot stands at its top.
import { describe, expect, it } from 'vitest';
import { ANSWER_W, CLOSE_H, FEW, fitOf, formOf, openAt, planOf, type DiagramGroup, type Plan, type Size, type Spot } from './layout';

const bot = { id: 'bot', group: 'needs' as DiagramGroup, w: ANSWER_W, h: 330 };
const items = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, group: (i < n / 5 ? 'needs' : i < n / 2 ? 'works' : 'done') as DiagramGroup, w: 320, h: 120 + (i % 3) * 30 }));
const DESK: Size = { w: 970, h: 580 };
/** The same with a scroll bar at its side. */
const SMALL: Size = { w: 955, h: 480 };
const WIDE: Size = { w: 2960, h: 980 };
const PHONE: Size = { w: 352, h: 600 };
const over = (a: Spot, b: Spot): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const plan = (n: number, room: Size): Plan => planOf(bot, items(n), room, n > FEW);

describe('the plan of the map', () => {
  it.each([[1, DESK], [3, DESK], [8, DESK], [9, DESK], [30, DESK], [30, WIDE], [200, WIDE], [3, PHONE], [30, PHONE]] as const)('%i tasks: every box has its own place inside the plan', (n, room) => {
    const p = plan(n, room);
    const all = [p.root, ...p.items];
    expect(p.items.map((x) => x.id).sort()).toEqual(items(n).map((x) => x.id).sort());
    for (const [i, a] of all.entries()) {
      expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= p.w && a.y + a.h <= p.h, `${a.id} lies inside`).toBe(true);
      for (const b of all.slice(i + 1)) expect(over(a, b), `${a.id} over ${b.id}`).toBe(false);
    }
  });

  it('three tasks open whole', () => {
    const p = plan(3, WIDE);
    expect(openAt(p, WIDE)).toBeLessThanOrEqual(fitOf(p, WIDE));
  });

  it.each([3, 9, 30])('%i tasks that do not fit open at full size, no wider than the window, the Bot at the top', (n) => {
    const p = plan(n, SMALL);
    expect(openAt(p, SMALL)).toBe(1);
    expect(p.w).toBeLessThanOrEqual(SMALL.w);
    expect(p.root.y).toBeLessThan(50);
  });

  it('a window too narrow for both stands them below each other, still at full size', () => {
    const room = { w: 800, h: 600 };
    const p = plan(3, room);
    expect(p.down).toBe(true);
    expect(openAt(p, room)).toBe(1);
  });

  it('many tasks stand in the frame of what they need', () => {
    const p = plan(30, WIDE);
    expect(p.frames.map((f) => f.id)).toEqual(['needs', 'works', 'done']);
    for (const x of p.items) {
      const f = p.frames.find((k) => k.group === x.group)!;
      expect(x.x >= f.x && x.y >= f.y && x.x + x.w <= f.x + f.w && x.y + x.h <= f.y + f.h).toBe(true);
    }
  });

  it('a Bot without tasks is not blown up', () => {
    expect(openAt(plan(0, WIDE), WIDE)).toBe(1);
  });

  it('a wide box with an open request stays inside its frame', () => {
    const own = items(30).map((x, i) => (i === 0 ? { ...x, w: ANSWER_W } : x));
    const p = planOf({ ...bot, w: 320 }, own, DESK, true);
    const f = p.frames[0]!;
    expect(p.items[0]!.x + p.items[0]!.w).toBeLessThanOrEqual(f.x + f.w);
  });

  const crew = (needs: number, works: number, done: number): DiagramGroup[] => [...Array<DiagramGroup>(needs).fill('needs'), ...Array<DiagramGroup>(works).fill('works'), ...Array<DiagramGroup>(done).fill('done')];
  const BIG: Size = { w: 1799, h: 978 };

  it('the richest form that fits: the request open, else to be opened by a press, else close boxes', () => {
    expect(formOf(crew(1, 1, 0), false, BIG)).toMatchObject({ close: false, opens: true });
    expect(formOf(crew(1, 1, 0), false, SMALL)).toMatchObject({ close: false, opens: false });
    expect(formOf(crew(1, 3, 1), false, BIG)).toMatchObject({ close: false, opens: false, framed: true });
    expect(formOf(crew(1, 3, 1), false, SMALL)).toMatchObject({ close: true, opens: false });
  });

  it.each([[crew(1, 3, 1), SMALL], [crew(2, 4, 3), DESK], [crew(4, 14, 12), DESK], [crew(4, 14, 12), BIG], [crew(0, 35, 165), DESK], [crew(0, 35, 165), BIG]] as const)('%# close boxes: as many as are shown open in sight at full size', (groups, room) => {
    const form = formOf(groups, false, room);
    expect(form.close).toBe(true);
    const seen = { needs: 0, works: 0, done: 0 };
    const shown = groups.flatMap((group, i) => (seen[group]++ < (group === 'needs' ? Infinity : form[group] ?? Infinity) ? [{ id: String(i), group, w: form.box, h: CLOSE_H[group] }] : []));
    expect(shown.filter((x) => x.group === 'needs')).toHaveLength(groups.filter((x) => x === 'needs').length);
    const p = planOf({ id: 'bot', group: 'works', w: form.root, h: 200 }, shown, room, form.framed, form);
    expect(p.w).toBeLessThanOrEqual(room.w);
    expect(p.h).toBeLessThanOrEqual(room.h);
    expect(openAt(p, room)).toBeGreaterThanOrEqual(1);
  });

  it('on a phone the tasks stand below the Bot, as wide as the window, at full size', () => {
    const p = plan(3, PHONE);
    expect(p.down).toBe(true);
    expect(openAt(p, PHONE)).toBe(1);
    expect(p.items.every((x) => x.y > p.root.y + p.root.h)).toBe(true);
  });
});
