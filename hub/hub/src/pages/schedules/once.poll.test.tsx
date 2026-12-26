// Vitest: the list and the one-time timers' own files. The list waits one second for them; a later answer settles in its row, and no row
// moves. At the 30 s poll a file is read again while its timer waits or says nothing the page can use, never again once it says how the
// timer ended, and anew for another account, realm or computer.
import { act, renderHook } from '@app/testing';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { failuresRisen } from './failAlert';
import { model, type SchedRow } from './logic';

const NOW = Date.UTC(2026, 11, 26, 15, 0);
const says = (state: string, at = '', due = '2026-12-26T14:00:00Z') => ({ due, state, at });
const DONE = says('done', '2026-12-26T14:00:31Z');
const entry = (name: string, gen: string, more: object = {}) => ({
  type: 'managed', id: `${gen.slice(0, 8)}-0000-4000-8000-${gen}`, user: 'user', name: `hoody-timer-${name}`, comment: 'once 2026-12-26T14:00:00Z', enabled: true, next_runs: [],
  command: `sh /home/user/.hoody/timers/${name}-${gen}/timer.sh run`, schedule: '0,15,30,45 * 26,27,28,29,30,31,1,2 12,1 *', expires_at: '2027-01-02T16:00:00Z', ...more,
});
const w = vi.hoisted(() => ({
  asked: [] as string[], entries: [] as object[], runs: [] as object[], core: { gen: 1, account: 'u1', realm: 'all' }, computer: 'A',
  file: (() => Promise.resolve({})) as (name: string, signal: AbortSignal) => Promise<unknown>,
}));
vi.mock('@core', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  fixtureModeActive: () => false,
  useCore: () => w.core,
  useCurrentComputer: () => ({ container: { id: w.computer } }),
  capture: () => ({ computer: w.computer }),
  version: async () => ({ supported: [] }),
  api: async (route: { path: string }, input: { params?: { parts?: string[] }; signal: AbortSignal }) => {
    const { path } = route;
    if (path.startsWith('/api/v1/files/')) {
      const name = input.params?.parts?.at(-2)?.slice(0, -13) ?? '';
      w.asked.push(name);
      return w.file(name, input.signal);
    }
    if (route === routes.overview) return { programs: [] };
    if (route === routes.info) return { features: ['entries_all'], utc_offset_seconds: 0 };
    if (route === routes.entries) return { total: w.entries.length, entries: w.entries };
    if (route === routes.runs) return { runs: w.runs };
    return route === routes.execList ? { schedules: [] } : {};
  },
}));
const { routes } = await import('./routes');
const { useSchedules } = await import('./data');

const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const open = () => renderHook(() => useSchedules());
type Page = ReturnType<typeof open>;
const rows = (p: Page): SchedRow[] => (p.result.current.data ? model(p.result.current.data, 'UTC').rows : []);
const ends = (p: Page) => rows(p).map((r) => [('name' in r.label ? r.label.name : ''), r.last.k]);
/** A file that answers when it is told to. */
const later = () => { let give: (v: unknown) => void = () => undefined; const p = new Promise((ok) => { give = ok; }); return { p, give }; };

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  Object.assign(w, { asked: [], entries: [entry('a', '0a1b2c3d4e5f')], runs: [], core: { gen: 1, account: 'u1', realm: 'all' }, computer: 'A', file: async () => says('waiting') });
});
afterEach(() => { vi.useRealTimers(); });

it('is read at each poll while it waits, and not again once it is settled', async () => {
  const p = open();
  await pass(0);
  expect(ends(p)).toEqual([['a', 'once_open']]);
  await pass(30_000);
  expect(w.asked).toHaveLength(2);
  w.file = async () => DONE;
  await pass(30_000);
  await pass(60_000);
  expect(w.asked).toHaveLength(3);
  expect(ends(p)).toEqual([['a', 'once_done']]);
});

it.each([
  ['an end without its time', says('done')],
  ['the end of another timer', says('done', '2026-12-25T14:00:31Z', '2026-12-25T14:00:00Z')],
])('%s is no end: it is read again', async (_what, file) => {
  w.file = async () => file;
  const p = open();
  await pass(0);
  await pass(60_000);
  expect(w.asked).toHaveLength(3);
  expect(ends(p)).toEqual([['a', 'unknown']]);
});

it.each([
  ['account', () => { w.core = { ...w.core, account: 'u2' }; }],
  ['realm', () => { w.core = { ...w.core, realm: 'r2' }; }],
  ['computer', () => { w.computer = 'B'; }],
])('another %s: what was kept is not shown there, the file is read anew', async (_what, change) => {
  w.file = async () => DONE;
  const p = open();
  await pass(0);
  await pass(30_000);
  expect(w.asked).toHaveLength(1);
  w.file = async () => says('waiting');
  change();
  p.rerender();
  await pass(0);
  expect(w.asked).toHaveLength(2);
  expect(ends(p)).toEqual([['a', 'once_open']]);
});

it('the list waits one second; what answers later settles in its row, and no row moves', async () => {
  w.entries = [entry('c', '0a1b2c3d4e51'), entry('a', '0a1b2c3d4e52'), entry('b', '0a1b2c3d4e53')];
  const [a, b] = [later(), later()];
  w.file = (name) => (name === 'a' ? a.p : name === 'b' ? b.p : Promise.resolve(DONE));
  const p = open();
  await pass(990);
  expect(p.result.current).toMatchObject({ data: undefined, isPending: true });
  await pass(20);
  expect(ends(p)).toEqual([['a', 'unknown'], ['b', 'unknown'], ['c', 'once_done']]);
  const first = p.result.current.data;
  b.give(says('missed', '2026-12-26T15:00:00Z'));
  await pass(0);
  // The page is given a new list: a change inside the one it holds would not be drawn.
  expect(p.result.current.data).not.toBe(first);
  expect(ends(p)).toEqual([['a', 'unknown'], ['b', 'once_missed'], ['c', 'once_done']]);
  a.give(DONE);
  await pass(0);
  expect(ends(p)).toEqual([['a', 'once_done'], ['b', 'once_missed'], ['c', 'once_done']]);
});

it('at a slow poll the row keeps what its file said last', async () => {
  const p = open();
  await pass(0);
  const slow = later();
  w.file = () => slow.p;
  await pass(31_500);
  expect(ends(p)).toEqual([['a', 'once_open']]);
  slow.give(DONE);
  await pass(0);
  expect(ends(p)).toEqual([['a', 'once_done']]);
});

it('a failed look is no news before the timer\'s own file has answered', async () => {
  w.runs = [{ user: 'user', entry_id: (w.entries[0] as { id: string }).id, run_id: 'r1', status: 'finished', exit_code: 1, started_at: '2026-12-26T14:15:00Z', finished_at: '2026-12-26T14:15:01Z' }];
  const slow = later();
  w.file = () => slow.p;
  const p = open();
  await pass(1100);
  const seen = new Map<string, number>();
  expect(rows(p)[0]).toMatchObject({ last: { k: 'unknown' }, attention: false });
  expect(failuresRisen(seen, rows(p))).toEqual([]);
  // Its file says nothing: the failed look is told in the row, and it is an old one, not one that has just failed.
  slow.give({});
  await pass(0);
  expect(rows(p)[0]).toMatchObject({ last: { k: 'failed' }, attention: true });
  expect(failuresRisen(seen, rows(p))).toEqual([]);
});

it('a page that moved on takes no late answer', async () => {
  const slow = later();
  const signals: AbortSignal[] = [];
  w.file = (_name, signal) => { signals.push(signal); return slow.p; };
  const p = open();
  await pass(1100);
  w.computer = 'B';
  w.entries = [entry('b', '0a1b2c3d4e60')];
  w.file = async () => DONE;
  p.rerender();
  await pass(1100);
  expect(signals[0]?.aborted).toBe(true);
  slow.give(DONE);
  await pass(0);
  // The late answer of the computer before neither shows its rows nor takes this one's away.
  expect(ends(p)).toEqual([['b', 'once_done']]);
});
