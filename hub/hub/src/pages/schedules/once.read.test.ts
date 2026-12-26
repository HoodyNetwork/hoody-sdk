// Vitest: a one-time timer's file, read through the page's own route and core's kit call. The answers are what the files program of a real
// computer gave for such files, made by hand there (status, type and body as they came). No answer may fail the list.
import { api } from '@core';
import { boot, calls, onFetch, R1, TARGET, type Reply } from '@core/test/env';
import { beforeEach, expect, it } from 'vitest';
import { type Call, loadSchedules } from './live';
import { model } from './logic';
import { routes } from './routes';

const DUE = Date.UTC(2026, 11, 25, 14, 0);
const FILE = '/home/user/.hoody/timers/hubread-0a1b2c3d4e5f/once.json';
const entry = {
  type: 'managed', user: 'user', id: '0a1b2c3d-0000-4000-8000-00000000000a', name: 'hoody-timer-hubread', comment: 'once 2026-12-25T14:00:00Z',
  command: 'sh /home/user/.hoody/timers/hubread-0a1b2c3d4e5f/timer.sh run', schedule: '0,15,30,45 * 25,26,27,28,29,30,31,1 12,1 *', expires_at: '2027-01-01T16:00:00Z', enabled: true,
};
const json = (text: string): Reply => ({ status: 200, text, headers: { 'content-type': 'application/json' } });
const said = (state: string, at: string) => json(`{"due":"2026-12-25T14:00:00Z","state":"${state}","at":"${at}"}`);

beforeEach(() => { boot({ realm: R1 }); });

async function last(answer: Reply) {
  onFetch(() => answer);
  const rest: Partial<Record<string, unknown>> = { overview: { programs: [] }, info: { features: ['entries_all'] }, entries: { total: 1, entries: [entry] }, runs: { runs: [] }, execList: { schedules: [] } };
  const call: Call = (name, input) => (name === 'once' ? api(routes.once, { target: TARGET, index: 1, ...input } as never) : Promise.resolve(rest[name] ?? {}));
  const raw = await loadSchedules(call, () => Promise.resolve({ supported: [] }), () => DUE + 3_600_000);
  expect(raw.cron).toMatchObject({ state: 'ok', complete: true });
  const { last: l, next } = model(raw, 'utc').rows[0]!;
  return { last: l, next };
}

it('asks the computer\'s files program for exactly that file', async () => {
  await last(said('waiting', ''));
  expect(calls.map((c) => [c.method, new URL(c.url).pathname])).toEqual([['GET', `/api/v1/files${FILE}`]]);
  expect(new URL(calls[0]!.url).hostname).toMatch(/^p1-c1-files-1\./);
});

/** Many timers that are due, each with its own folder; `answer` gives what the files program does with a call. */
async function many(n: number, answer: () => Promise<unknown>): Promise<number> {
  const hex = (i: number) => i.toString(16).padStart(12, '0');
  const entries = Array.from({ length: n }, (_, i) => ({ ...entry, id: `0a1b2c3d-0000-4000-8000-${hex(i)}`, command: entry.command.replace('0a1b2c3d4e5f', hex(i)) }));
  const rest: Partial<Record<string, unknown>> = { overview: { programs: [] }, info: { features: ['entries_all'] }, entries: { total: n, entries }, runs: { runs: [] }, execList: { schedules: [] } };
  let asked = 0;
  const call: Call = (name) => (name === 'once' ? ((asked += 1), answer()) : Promise.resolve(rest[name] ?? {}));
  const raw = await loadSchedules(call, () => Promise.resolve({ supported: [] }), () => DUE + 3_600_000);
  expect(raw.cron).toMatchObject({ state: 'ok', complete: true });
  expect(raw.cron.items).toHaveLength(n);
  return asked;
}

it('reads many of them a few at a time, and each of them', async () => {
  let [now, most] = [0, 0];
  const asked = await many(20, async () => { now += 1; most = Math.max(most, now); await new Promise((r) => setTimeout(r, 1)); now -= 1; throw { status: 404 }; });
  expect([asked, most]).toEqual([20, 4]);
});

it('does not wait long for a files program that says nothing, and does not ask it for the rest', async () => {
  expect(routes.once.timeoutMs).toBe(5000);
  expect(await many(20, () => Promise.reject({ kind: 'timeout', status: 0 }))).toBe(4);
});

it.each([
  ['half written', json('{"due":"2026-12-25T14:00:00Z","sta')],
  ['too large', json(JSON.stringify('x'.repeat(5000)))],
  ['refused', { status: 403, text: '{}', headers: { 'content-type': 'application/json' } }],
])('one file that is %s does not keep the others from being read', async (_what, broken) => {
  let n = 0;
  onFetch(() => ((n += 1) === 1 ? broken : said('waiting', '')));
  expect(await many(20, () => api(routes.once, { target: TARGET, index: 1, params: { parts: ['a', 'once.json'] } } as never))).toBe(20);
});

it.each([
  ['waiting', said('waiting', ''), { k: 'once_open' }, { k: 'due' }],
  ['done', said('done', '2026-12-25T14:00:05Z'), { k: 'once_done', at: DUE + 5000 }, { k: 'over' }],
  ['missed', said('missed', '2026-12-25T16:15:02Z'), { k: 'once_missed', at: DUE }, { k: 'over' }],
  ['cut off', said('cut', '2026-12-25T14:00:05Z'), { k: 'once_cut', at: DUE + 5000 }, { k: 'over' }],
  ['no file', { status: 404, text: '{"error":"File or directory not found","success":false}', headers: { 'content-type': 'application/json; charset=UTF-8' } }, { k: 'unknown' }, { k: 'unknown' }],
  ['half a file', json('{"due":"2026-12-25T14:00:00Z","sta'), { k: 'unknown' }, { k: 'unknown' }],
  ['an empty file', json(''), { k: 'unknown' }, { k: 'unknown' }],
] as const)('%s', async (_what, answer, l, next) => {
  expect(await last(answer)).toEqual({ last: l, next });
});
