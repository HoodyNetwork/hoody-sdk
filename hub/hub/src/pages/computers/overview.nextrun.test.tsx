// Vitest: the next run the Overview of a computer names, with the real reads. An agent's timer whose cron line can name more times than it has
// counts with the run the agent tells of; without that only when its own file says the line is right, as it may name a run that never comes.
// drawn: which timers are asked about, and when that ends, is decided by the hook over several renders with the real reads
// eslint-disable-next-line no-restricted-imports -- a test harness: the read is used alone, with the real core
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { answers, bootFixtureCore, FIXTURE_TARGET, queryClient, reply, timerFileRoute, timerRoute } from '@core';
import { type NextRun, useNextRuns } from './parts/inside/overview/reads';
import { routes } from './routes';
import type { Computer } from './types';

const { ok, refused } = answers;
const c = { id: FIXTURE_TARGET.container.id, project_id: FIXTURE_TARGET.project.id, server_name: FIXTURE_TARGET.container.server_name ?? '' } as unknown as Computer;
const MIN = 60_000, HOUR = 60 * MIN;
const now = Date.now();
const iso = (at: number) => new Date(at).toISOString();
const ID = 'release-check-0a1b2c3d4e5f';
const timer = (id = ID, inMs = 58 * MIN) => ({ user: 'user', id, name: 'hoody-timer-release-check', command: `sh /home/user/.hoody/timers/${id}/timer.sh run`, schedule: '14 14,15 * * *', enabled: true, next_runs: [iso(now + inMs)] });
const own = { user: 'user', id: 'backup', name: 'Nightly backup', command: 'backup.sh', schedule: '0 2 * * *', enabled: true, next_runs: [iso(now + 9 * HOUR)] };

let last: NextRun[] | undefined;
let asked: string[] = [], read: string[] = [];
function Reader() { last = useNextRuns(c, true); return null; }
function show(entries: object[], says: (id: string) => unknown, conf: (id: string) => string | null = () => null) {
  bootFixtureCore({ rules: [
    reply(routes.cronEntries, ok({ entries, total: entries.length })),
    reply(timerRoute, (r) => { const id = /timers\/([^/?]+)/.exec(r.path)?.[1] ?? ''; asked.push(id); return says(id) as never; }),
    reply(timerFileRoute, (r) => {
      const id = /timers\/([^/?]+)\/conf/.exec(decodeURIComponent(r.path))?.[1] ?? '';
      read.push(id);
      const text = conf(id);
      // Only lines the pattern names leave the computer.
      const pattern = new RegExp(String(r.query.pattern ?? '^$'));
      return (text === null ? refused(404, 'NOT_FOUND') : ok({ matches: text.split('\n').filter((line) => pattern.test(line)).map((line) => ({ line })) })) as never;
    }),
  ] });
  render(<QueryClientProvider client={queryClient}><Reader /></QueryClientProvider>);
}
const settle = () => act(() => new Promise((r) => setTimeout(r, 20)));
afterEach(() => { cleanup(); queryClient.clear(); last = undefined; asked = []; read = []; });

it('takes the run the agent tells of, not the hour of the line', async () => {
  show([timer(), own], () => ok({ timer_id: ID, over: false, paused: false, next_run: iso(now + 24 * HOUR) }));
  await waitFor(() => expect(last?.map((r) => r.name)).toEqual(['Nightly backup', 'hoody-timer-release-check']));
  expect(last![1]!.at).toBe(now + 24 * HOUR);
});

it('an agent that does not tell: one whose line is surely right by its own file stays, any other is left out', async () => {
  const daily = { ...timer('daily-0a1b2c3d4e5f'), name: 'hoody-timer-daily', schedule: '0 4 * * *' };
  const weekdays = { ...timer('weekdays-0a1b2c3d4e5f', 5 * MIN), name: 'hoody-timer-weekdays', schedule: '0 4 * * *' };
  const unread = { ...timer('unread-0a1b2c3d4e5f', 6 * MIN), name: 'hoody-timer-unread', schedule: '0 4 * * *' };
  const conf = (id: string) => (id.startsWith('unread') ? null : `SID=x\nPERIOD=86400\nZONE=Asia/Dubai\nDAYS=${id.startsWith('weekdays') ? '12345' : '1234567'}\nAT=08:00\n`);
  show([timer(), daily, weekdays, unread, own], () => refused(404, 'NOT_FOUND'), conf);
  await waitFor(() => expect(last?.map((r) => r.name)).toEqual(['hoody-timer-daily', 'Nightly backup']));
  await settle();
  expect(last?.map((r) => [r.name, r.at])).toEqual([['hoody-timer-daily', now + 58 * MIN], ['Nightly backup', now + 9 * HOUR]]);
  expect(read.slice().sort()).toEqual(['daily-0a1b2c3d4e5f', ID, 'unread-0a1b2c3d4e5f', 'weekdays-0a1b2c3d4e5f']);
});

it('one the agent says is over is left out, and its file is not read', async () => {
  show([timer(), own], () => ok({ timer_id: ID, over: true, paused: false }));
  await waitFor(() => expect(asked).toHaveLength(1));
  await settle();
  expect([last?.map((r) => r.name), read]).toEqual([['Nightly backup'], []]);
});

const many = (n: number) => Array.from({ length: n }, (_, i) => timer(`release-check-0a1b2c3d4e${String(i).padStart(2, '0')}`, (i + 1) * MIN));
const says = (id: string, inMs: number) => ok({ timer_id: id, over: false, paused: false, next_run: iso(now + inMs) });

it('asks no more once the next run is sure, and never about one after it', async () => {
  show([...many(9), own, timer(ID, 10 * HOUR)], (id) => says(id, id.endsWith('01') ? 2 * MIN : 24 * HOUR));
  await waitFor(() => expect(last?.[0]?.at).toBe(now + 2 * MIN));
  await settle();
  expect(asked).toHaveLength(4);
});

it('goes on a few at a time while a later one could come first, up to twenty', async () => {
  show([...many(6), own], (id) => says(id, id.endsWith('05') ? 6 * MIN : 24 * HOUR));
  await waitFor(() => expect(last?.[0]?.at).toBe(now + 6 * MIN));
  expect(asked).toHaveLength(6);
  cleanup(); queryClient.clear(); asked = [];
  show([...many(30), own], (id) => says(id, 24 * HOUR));
  await waitFor(() => expect(asked).toHaveLength(20));
  await settle();
  expect([asked.length, last?.[0]?.name]).toEqual([20, 'Nightly backup']);
});

it('one the line lists no run for counts with the run the agent tells of', async () => {
  show([{ ...timer(), next_runs: [] }, own], (id) => says(id, HOUR));
  await waitFor(() => expect(last?.map((r) => r.at)).toEqual([now + HOUR, now + 9 * HOUR]));
});

it('a person\'s own run that has passed hides no timer after it', async () => {
  show([{ ...own, id: 'past', next_runs: [iso(now - MIN)] }, timer()], (id) => says(id, HOUR));
  await waitFor(() => expect(last?.map((r) => r.at)).toEqual([now + HOUR]));
});

it('of a schedule whose first listed run has passed, the one after it counts', async () => {
  show([{ ...own, next_runs: [iso(now - MIN), iso(now + 4 * MIN)] }, timer()], (id) => says(id, HOUR));
  await waitFor(() => expect(last?.map((r) => [r.name, r.at])).toEqual([['Nightly backup', now + 4 * MIN]]));
  await settle();
  expect(asked).toEqual([]);
});

it('a run told of that has passed is no next run', async () => {
  show([timer(), own], (id) => says(id, -MIN));
  await waitFor(() => expect(asked).toHaveLength(1));
  await settle();
  expect(last?.map((r) => r.name)).toEqual(['Nightly backup']);
});
