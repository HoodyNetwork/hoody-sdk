// The numbers beside a computer's rows in the left menu, with the real reads: what each counts, what is asked for them, and that the page's
// own reads keep their answers.
// eslint-disable-next-line no-restricted-imports -- a test harness: the numbers are drawn alone, with the real reads
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answers, bootFixtureCore, computersPage, defineQuery, FIXTURE_TARGET, queryClient, reply, type FixtureRule } from '@core';
import { scheduleCountsAgain } from './countsAgain';
import { usePrograms, useRuntime } from './data';
import { type ComputerNumbers, NumbersOf } from './menuNumbers';
import { routes } from './routes';
import type { Program } from './types';

const { ok } = answers;
const target = FIXTURE_TARGET;
const program = (id: number, name: string, status: string, kit = false) => ({ id, name, hoody_kit: kit, states_known: true, status, boot: true, instances: [] });
const asked: string[] = [];
const told = (name: string, answer: unknown) => () => { asked.push(name); return ok(answer); };
const rules = (programs: unknown[], more: FixtureRule[] = []): FixtureRule[] => [...more,
  reply(routes.programsOverview, told('programs', { programs, features: [] })),
  reply(routes.cronEntries, told('cron', { entries: [{ id: 'a' }], total: 3 })),
  reply(routes.scriptTimers, told('exec', { schedules: [{}, {}] })),
  reply(routes.webTimers, told('curl', { items: [{}] })),
  reply(routes.chatLoops, told('loops', { items: [{ id: 'l', session_id: 's' }], meta: { total: 1 } })),
];
let last: ComputerNumbers = {};
const seen: ComputerNumbers[] = [];
const keep = (n: ComputerNumbers) => { last = n; seen.push(n); };
let page: Program[] | undefined;
let ports: number[] | undefined;
/** What the opened computer's page reads itself. */
function Page() {
  page = usePrograms({ id: target.container.id, project_id: target.project.id, server_name: target.container.server_name ?? '' }, true).data;
  ports = useRuntime(target.container.id, true).data?.yours.map((l) => l.port).sort((a, b) => a - b);
  return null;
}
const show = (r: FixtureRule[], also = false) => {
  bootFixtureCore({ rules: r });
  return render(<QueryClientProvider client={queryClient}><NumbersOf target={target} onNumbers={keep} />{also && <Page />}</QueryClientProvider>);
};
const settle = () => act(() => new Promise((r) => setTimeout(r, 60)));
afterEach(() => { cleanup(); queryClient.clear(); asked.length = 0; seen.length = 0; last = {}; page = undefined; });

describe('the numbers of one computer', () => {
  it('programs are the person\'s own that run; schedules are those of every kind whose program runs', async () => {
    show(rules([program(1, 'web', 'running'), program(2, 'worker', 'fatal'), program(3, 'old', 'stopped'), program(9, 'hoody-exec', 'running', true), program(10, 'hoody-curl', 'running', true), program(11, 'hoody-agent', 'running', true)]));
    await waitFor(() => expect(last).toMatchObject({ programs: 1, programsAtLeast: true, failed: true, schedules: 7, schedulesAtLeast: false }));
    expect(asked.slice().sort()).toEqual(['cron', 'curl', 'exec', 'loops', 'programs']);
  });

  it('a kind whose program stands still is not asked, so counting starts nothing', async () => {
    show(rules([program(1, 'web', 'running'), program(10, 'hoody-curl', 'stopped', true)]));
    await waitFor(() => expect(last).toMatchObject({ schedules: 3, schedulesAtLeast: true }));
    expect(asked.slice().sort()).toEqual(['cron', 'programs']);
  });

  it('web requests saved in a program that stands still make the number "at least", as the Schedules page says; none saved, it is whole', async () => {
    const still = [program(10, 'hoody-curl', 'stopped', true), program(12, 'hoody-files', 'running', true)];
    const one = { name: '0b0c1d2e-0000-4000-8000-000000000001.json' };
    show(rules(still, [reply(routes.webSaved, ok({ entries: [one, { name: 'readme.txt' }] }))]));
    await waitFor(() => expect(last).toMatchObject({ schedules: 3, schedulesAtLeast: true }));
    cleanup(); queryClient.clear(); last = {};
    show(rules(still, [reply(routes.webSaved, ok({ entries: [] }))]));
    await waitFor(() => expect(last).toMatchObject({ schedules: 3, schedulesAtLeast: false }));
    cleanup(); queryClient.clear(); last = {};
    // Never used: it has no folder yet.
    show(rules(still, [reply(routes.webSaved, answers.refused(404, 'NOT_FOUND'))]));
    await waitFor(() => expect(last).toMatchObject({ schedules: 3, schedulesAtLeast: false }));
  });

  it('a computer made without the Hoody Kit is asked nothing', async () => {
    bootFixtureCore({ rules: rules([program(1, 'web', 'running')]) });
    queryClient.setQueryData(computersPage.key(undefined), { data: { computers: [{ id: target.container.id, name: 'atlas', status: 'running', hoody_kit: false }] } });
    render(<QueryClientProvider client={queryClient}><NumbersOf target={target} onNumbers={keep} /></QueryClientProvider>);
    await settle();
    act(() => scheduleCountsAgain(target.container.id));
    await settle();
    expect(asked).toEqual([]);
    expect(last.programs).toBeUndefined();
    expect(last.schedules).toBeUndefined();
  });

  it('what is not known has no number: an answer without its list, and a program whose state nobody knows', async () => {
    show(rules([program(9, 'hoody-exec', 'running', true)], [reply(routes.scriptTimers, ok({})), reply(routes.cronEntries, ok({ entries: [], total: 0 }))]));
    await waitFor(() => expect(asked).toContain('programs'));
    await settle();
    expect(last.programs).toBeUndefined();
    expect(last.schedules).toBeUndefined();
    expect(last.terminals).toBeUndefined();
  });

  it('a kind that does not answer leaves the others counted, as "at least"', async () => {
    show(rules([program(11, 'hoody-agent', 'running', true)], [reply(routes.chatLoops, answers.refused(401, 'UNAUTHORIZED'))]));
    await waitFor(() => expect(last).toMatchObject({ schedules: 3, schedulesAtLeast: true }));
  });

  it('while the kinds still answer there is no number yet, never one that grows', async () => {
    show(rules([program(10, 'hoody-exec', 'running', true), program(11, 'hoody-agent', 'running', true), program(12, 'hoody-curl', 'running', true)]));
    await waitFor(() => expect(last).toMatchObject({ schedules: 7, schedulesAtLeast: false }));
    expect([...new Set(seen.map((n) => n.schedules))]).toEqual([undefined, 7]);
  });

  it('with the page open, what listens beside the list counts too, and the page\'s own answers stay what they were', async () => {
    const services = [
      { port: 3000, program: 'node', protocol: 'tcp', ip: '0.0.0.0' },
      { port: 5432, program: 'postgres', protocol: 'tcp', ip: '127.0.0.1' },
    ];
    show(rules([{ ...program(1, 'web', 'running'), instances: [{ port: 3000, status: 'running' }] }],
      [reply(routes.runtime, told('runtime', { data: { runtime_info: { network_services: services, terminals: [{}, {}], displays: [] } } }))]), true);
    // The page has read the ports: "web" is one program with its port, postgres listens beside it.
    await waitFor(() => expect(last).toMatchObject({ programs: 2, programsAtLeast: false, terminals: 2 }));
    expect(page?.map((p) => p.name)).toEqual(['web']);
    expect(ports).toEqual([3000, 5432]);
    expect(asked.filter((x) => x === 'programs' || x === 'runtime').sort()).toEqual(['programs', 'runtime']);
  });

  it('going to another page and back asks nothing again', async () => {
    const r = rules([program(1, 'web', 'running')]);
    const { rerender } = show(r);
    await waitFor(() => expect(last.schedules).toBe(3));
    const before = asked.length;
    rerender(<QueryClientProvider client={queryClient}><i /></QueryClientProvider>);
    last = {};
    rerender(<QueryClientProvider client={queryClient}><NumbersOf target={target} onNumbers={keep} /></QueryClientProvider>);
    await waitFor(() => expect(last).toMatchObject({ programs: 1, schedules: 3 }));
    await settle();
    expect(asked).toHaveLength(before);
  });

  it('a schedule was made on the Schedules page: the number follows, each kind asked once more', async () => {
    let total = 3;
    show(rules([program(1, 'web', 'running')], [reply(routes.cronEntries, () => { asked.push('cron'); return ok({ entries: [{ id: 'a' }], total }); })]));
    await waitFor(() => expect(last.schedules).toBe(3));
    asked.length = 0;
    total = 4;
    act(() => scheduleCountsAgain('another computer'));
    await settle();
    expect(asked).toEqual([]);
    act(() => scheduleCountsAgain(target.container.id));
    await waitFor(() => expect(last.schedules).toBe(4));
    await settle();
    expect(asked.slice().sort()).toEqual(['cron', 'programs']);
  });

  it('the first schedule of a script starts its program: that kind is counted from then on', async () => {
    let state = 'stopped';
    show(rules([], [reply(routes.programsOverview, () => { asked.push('programs'); return ok({ programs: [program(9, 'hoody-exec', state, true)], features: [] }); })]));
    await waitFor(() => expect(last.schedules).toBe(3));
    state = 'running';
    act(() => scheduleCountsAgain(target.container.id));
    await waitFor(() => expect(last.schedules).toBe(5));
  });

  it('Programs & addresses reads that a program failed: the menu asks once and has its lamp', async () => {
    let state = 'running';
    show(rules([], [reply(routes.programsOverview, () => { asked.push('programs'); return ok({ programs: [program(1, 'web', state)], features: [] }); })]));
    await waitFor(() => expect(last).toMatchObject({ programs: 1, failed: false }));
    const theirs = defineQuery<unknown, unknown, typeof target>(routes.programsOverview, { input: (t) => ({ index: 1, target: t }) });
    await act(async () => { await theirs.fetch(target); });
    await settle();
    asked.length = 0;
    // The same answer again is no reason to ask.
    await act(async () => { await theirs.fetch(target); });
    await settle();
    expect(asked).toEqual(['programs']);
    state = 'fatal';
    await act(async () => { await theirs.fetch(target); });
    await waitFor(() => expect(last.failed).toBe(true));
    await settle();
    expect(asked).toEqual(['programs', 'programs', 'programs']);
  });

  it('five minutes later each kind is asked once more, and no sooner', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      show(rules([program(1, 'web', 'running'), program(9, 'hoody-exec', 'running', true)]));
      await waitFor(() => expect(last.schedules).toBe(5));
      asked.length = 0;
      await act(() => vi.advanceTimersByTimeAsync(4 * 60_000));
      expect(asked).toEqual([]);
      await act(() => vi.advanceTimersByTimeAsync(70_000));
      await waitFor(() => expect(asked.slice().sort()).toEqual(['cron', 'exec', 'programs']));
    } finally {
      vi.useRealTimers();
    }
  });
});
