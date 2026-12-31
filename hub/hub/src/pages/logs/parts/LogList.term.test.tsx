import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderPage } from '../../../../scripts/term/render';
import { cursorKeyOf } from './LogList.term';
import { act, semanticsOf, type SemNode } from '../../../term/prim/semantics';

let close: (() => void) | null = null;
afterEach(() => { close?.(); close = null; });

const rowsOf = (frame: string) => frame.split('\n').filter((l) => /\d\d:\d\d:\d\d/.test(l));
/** The line of column names. The page's own first sentence says "What happened" too. */
const headOf = (frame: string): string => {
  const heads = frame.split('\n').filter((l) => /\bFrom\b.*What happened/.test(l));
  expect(heads).toHaveLength(1);
  return heads[0]!;
};

/** The page and its frame once the list is drawn: in a long run (other files first) the first settle can still show
 *  "Loading…" (`frame` is the snapshot taken then; settle() answers the current one). The time line stands above the
 *  list: 60 rows leave the list a screen of its own. */
async function open(): Promise<{ s: Awaited<ReturnType<typeof renderPage>>; frame: string }> {
  const s = await renderPage({ page: 'logs', cols: 120, rows: 60 });
  let frame = s.frame;
  for (let i = 0; i < 20 && rowsOf(frame).length === 0; i++) {
    await new Promise((r) => setTimeout(r, 250));
    frame = await s.settle();
  }
  return { s, frame };
}

test('the list draws its own rows on the table primitives: head, measured words, a path keeping its tail', async () => {
  const { s, frame } = await open();
  close = () => s.close();
  expect(s.failures).toEqual([]);
  expect(frame).toContain('What happened');
  const rows = rowsOf(frame);
  expect(rows.length).toBeGreaterThan(5);
  // The engine's middle cut ("ope...ownload") never appears: What gives way at its end or keeps a path's tail.
  expect(frame).not.toMatch(/\w\.\.\.\w/);
  // The cursor bar sits on the first row.
  expect(rows[0]).toMatch(/[▌›] \d\d:\d\d:\d\d/);
}, 60_000);

test('↓ moves the cursor to the next row (the page\'s active row), as the kit table does', async () => {
  const { s, frame } = await open();
  close = () => s.close();
  const before = rowsOf(frame);
  await s.keys.press('down');
  const after = rowsOf(await s.settle());
  expect(before[1]).not.toMatch(/^[^\d]*[▌›] /);
  expect(after[1]).toMatch(/[▌›] \d\d:\d\d:\d\d/);
}, 60_000);

test('at 80 columns the list sheds columns instead of cutting the result words', async () => {
  const s = await renderPage({ page: 'logs', cols: 80, rows: 24 });
  close = () => s.close();
  expect(s.failures).toEqual([]);
  expect(s.frame).not.toMatch(/Too m…|Not fo…/);
}, 60_000);

test('Result and From are as wide as the words of the rows read, so What happened keeps the room', async () => {
  const s = await renderPage({ page: 'logs', cols: 80, rows: 90 });
  close = () => s.close();
  let frame = s.frame;
  for (let i = 0; i < 20 && rowsOf(frame).length === 0; i++) {
    await new Promise((r) => setTimeout(r, 250));
    frame = await s.settle();
  }
  expect(s.failures).toEqual([]);
  // Every row read here is from Visits: From holds that word (6 cells), not "Proxy decisions" (was 16). Result stays
  // as wide as "Too many requests": a row of the list read says it, further down.
  expect(headOf(frame)).toMatch(/From {1,6}What happened/);
  expect(frame).not.toMatch(/Too m…|Not fo…/);
  expect(frame).toMatch(/● Not found +Visits/);
}, 60_000);

test('What happened keeps its words at 120 columns: the Visitor column comes in only where both fit', async () => {
  const s = await renderPage({ page: 'logs', cols: 120, rows: 60 });
  close = () => s.close();
  let frame = s.frame;
  for (let i = 0; i < 20 && rowsOf(frame).length === 0; i++) {
    await new Promise((r) => setTimeout(r, 250));
    frame = await s.settle();
  }
  expect(s.failures).toEqual([]);
  expect(frame).toContain('Terminal: opened');
  expect(headOf(frame)).not.toContain('Visitor');
  await s.resize(200, 60);
  const wide = await s.settle();
  expect(headOf(wide)).toContain('Visitor');
  expect(wide).toContain('Terminal: opened');
}, 60_000);

test('Tab leaves the list and comes back to it: its rows are a stop in the focus order', async () => {
  const { s, frame } = await open();
  close = () => s.close();
  expect(rowsOf(frame).length).toBeGreaterThan(5);
  // The cursor row draws ▌ while the list has the focus and no mark while something else has it (the mark comes back
  // on the same row with the focus).
  const mark = () => (rowsOf(s.frame)[0] ?? '').match(/(▌) \d\d:\d\d:\d\d/)?.[1] ?? '';
  // The list takes the first focus, or the first Tab reaches it.
  for (let i = 0; i < 160 && mark() !== '▌'; i++) await s.keys.press('tab');
  expect(mark()).toBe('▌');
  let away = false;
  let back = false;
  for (let i = 0; i < 160 && !back; i++) {
    await s.keys.press('tab');
    if (mark() === '') away = true;
    else if (away && mark() === '▌') back = true;
  }
  expect(s.failures).toEqual([]);
  expect({ away, back }).toEqual({ away: true, back: true });
}, 90_000);

test('the cursor falls back to the first row when its row is filtered out, never to nothing', () => {
  const data = [{ k: 'v1' }, { k: 'v2' }, { k: 'v3' }];
  expect(cursorKeyOf('v2', data)).toBe('v2');
  expect(cursorKeyOf('gone', data)).toBe('v1');
  expect(cursorKeyOf(undefined, data)).toBe('v1');
  expect(cursorKeyOf('v2', [])).toBeUndefined();
});

test('Jump to newest takes the cursor to the newest row; the next live row keeps it there (Live does not pause again)', async () => {
  const s = await renderPage({ page: 'logs', fx: 'live', cols: 120, rows: 60 });
  close = () => s.close();
  const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
  const nodes = (): SemNode[] => {
    const out: SemNode[] = [];
    const walk = (ns: readonly SemNode[]): void => { for (const n of ns) { out.push(n); walk(n.children); } };
    walk(semanticsOf({ root: (s.renderer as unknown as { root: never }).root, stdin: (s.renderer as unknown as { stdin: never }).stdin }));
    return out;
  };
  let frame = s.frame;
  for (let i = 0; i < 20 && rowsOf(frame).length === 0; i++) { await wait(250); frame = await s.settle(); }
  // Live on (the fixture starts with it off); its rows (one every 2.5 s, world.ts liveEveryMs) grow the list.
  act(nodes().find((n) => n.role === 'switch' && /Live/.test(n.name))!, 'press');
  await wait(12_000);
  await s.settle();
  // Reading: the cursor walks down past the first screen (the view scrolls), so Live rows wait behind the pill.
  act(nodes().find((n) => n.role === 'row')!, 'focus');
  for (let i = 0; i < 40; i++) await s.keys.press('down');
  frame = await s.settle();
  expect(rowsOf(frame)[0]).not.toMatch(/▌ \d\d:\d\d:\d\d/);
  const pill = /\d+ new · Jump to newest/;
  for (let i = 0; i < 40 && !pill.test(frame); i++) { await wait(250); frame = await s.settle(); }
  expect(frame).toMatch(pill);
  act(nodes().find((n) => n.role === 'button' && pill.test(n.name))!, 'press');
  frame = await s.settle();
  // The cursor is on the first (newest) row, and stays there when the next live rows arrive: an old active row (the one
  // walked to) would pull the view back down, Live would pause again and the pill come back.
  // The mark is drawn only while the list has the keys (the pill had them and is gone): Tab back to the list first.
  const onFirst = /^[^\d]*▌ \d\d:\d\d:\d\d/;
  const anyMark = (f: string): boolean => rowsOf(f).some((r) => /▌ \d\d:\d\d:\d\d/.test(r));
  for (let i = 0; i < 160 && !anyMark(frame); i++) { await s.keys.press('tab'); frame = await s.settle(); }
  expect(rowsOf(frame)[0]).toMatch(onFirst);
  // More than two live intervals: new rows arrive (the clock that stamps them may be the fixture's or the real one, so
  // the rows are not told apart by time), and the cursor stays on the first row with no pill.
  await wait(6_000);
  const next = await s.settle();
  expect(rowsOf(next)[0]).toMatch(onFirst);
  expect(next).not.toMatch(pill);
}, 120_000);

test('both newest actions (the list pill above and the notes\' Show newest) run the one handler the test above drives', () => {
  // view.tsx is the page's, web and terminal: the pill's behaviour is proved above, so the notes' action must be the
  // same handler, not a copy that could forget the cursor reset.
  const src = readFileSync(join(import.meta.dir, '..', 'view.tsx'), 'utf8');
  expect(src).toMatch(/const toNewest = \(\): void => \{ setActive\(undefined\); logs\?\.jumpToNewest\(\); \};/);
  expect(src.match(/onJump=\{toNewest\}/g)?.length).toBe(1);
  expect(src.match(/onNewest=\{toNewest\}/g)?.length).toBe(1);
  expect(src.match(/jumpToNewest\(/g)?.length).toBe(1);
});
