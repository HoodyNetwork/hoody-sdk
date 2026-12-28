// Logs in the terminal: a press on Show newer brings the newer lines into view, down to a mark and the line that was the
// first: a press always shows that something happened, wherever the cursor's row stands. A last press that finds nothing
// newer takes the button and the mark away and shows the newest line.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
let giveBack: (() => void) | null = null;
afterEach(() => { giveBack?.(); giveBack = null; s?.close(); s = null; });

/** The page reads the log at most once in two seconds after its first ten reads, and the fixture's clock stands still:
 *  from here on it goes 10 s further with every call. */
function movingClock(): () => void {
  const was = globalThis.Date;
  let ahead = 0;
  const now = () => was.now() + ahead;
  (globalThis as { Date: DateConstructor }).Date = new Proxy(was, { get: (T, k, r) => (k === 'now' ? now : Reflect.get(T, k, r)) });
  giveBack = () => { (globalThis as { Date: DateConstructor }).Date = was; };
  return () => { ahead += 10_000; };
}
function all(role: Role, name: string | RegExp) {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), role, { name });
}
/** Until no read of this button is on its way: it is there and disabled meanwhile. The renderer holds the fixture's
 *  answers until they are let go. */
async function rested(key: 'act.older' | 'act.newer') {
  for (let i = 0; i < 20; i++) {
    const b = all('button', strings[key])[0];
    if (!b?.states.disabled) return b;
    await s!.releaseHeld();
  }
  throw new Error(`${strings[key]} never became ready`);
}
async function press(key: 'act.older' | 'act.newer') {
  const b = await rested(key);
  if (!b) throw new Error(`no ${strings[key]}`);
  act(b, 'press');
  await s!.settle();
  await rested(key);
}
const SEEN = strings['live.seen'];
/** The lines of the list that name a time, and the mark. */
const lines = (frame: string): string[] => frame.split('\n').map((l) => l.replace(/^.{23}│/u, '')).filter((l) => /\d\d:\d\d:\d\d/.test(l) || l.includes(SEEN));
const time = (l: string | undefined): string => /\d\d:\d\d:\d\d/.exec(l ?? '')?.[0] ?? '';

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`Show newer shows the newer lines above a mark, the last press too (${cols}x${rows})`, async () => {
    s = await renderPage({ page: 'logs', path: '/logs?src=visits', fx: 'pastWindow', cols, rows });
    const tick = movingClock();
    await s.settle();
    for (let i = 0; i < 14 && !all('button', strings['act.newer']).length; i++) { tick(); await press('act.older'); }
    const first = time(lines(await s.settle())[0]);
    tick();
    await press('act.newer');
    const after = lines(await s.settle());
    const mark = after.findIndex((l) => l.includes(SEEN));
    expect(mark).toBeGreaterThan(3);
    expect(after.length).toBe(mark + 2);
    expect(time(after[mark + 1])).toBe(first);
    // Those were the last ones (the sample has 2,300 lines): the next press finds no newer line. The button goes, and the
    // newest line shows, with the cursor on it.
    tick();
    await press('act.newer');
    const last = lines(await s.settle());
    expect(all('button', strings['act.newer'])).toHaveLength(0);
    expect(time(last[0]) > time(after[0])).toBe(true);
    expect(last[0]).toMatch(/[▌›] \d\d:\d\d:\d\d/);
    for (let i = 0; i < 3; i++) await s.keys.press('up');
    expect(time(lines(await s.settle())[0]), 'no line above it').toBe(time(last[0]));
    expect(s.traps).toEqual([]);
    expect(s.failures).toEqual([]);
  }, 180_000);
}
