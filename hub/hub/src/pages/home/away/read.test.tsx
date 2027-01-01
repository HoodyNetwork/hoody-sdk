// read.ts over the sample transport: which reads go out when Home opens, how often, and what is kept for the next visit.
// drawn: the reads belong to a hook, and which of them go out again is only seen when it is mounted and drawn a second time
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoreQueryProvider as wrap, PATIENCE as ANSWER_MS, aliasRoutes, answers, bootFixtureCore, botsListRoute, programRoutes, queryClient, reply, usePrefUpdate, type FixtureAnswer } from '@core';
import { containersRoute } from '../data';
import { parsePrefs, type Prefs } from '../logic';
import { useAway, type AwayComputer, type AwayRead } from './read';
import { awayRoutes } from './routes';
import { FIRST_LOOK } from './visit';

async function flush(): Promise<void> { for (let i = 0; i < 40; i++) await act(async () => { await new Promise((r) => { setTimeout(r, 0); }); }); }

const id = (c: string): string => c.repeat(24);
const [ATLAS, FJORD, CEDAR, LINK] = [id('a'), id('b'), id('c'), id('d')];
const wire = [
  { id: ATLAS, name: 'atlas', status: 'running', project_id: id('e'), server_name: 's-1' },
  { id: FJORD, name: 'fjord', status: 'running', project_id: id('e'), server_name: 's-2' },
  { id: CEDAR, name: 'cedar', status: 'stopped', project_id: id('e'), server_name: 's-3' },
];
const shown: AwayComputer[] = wire.map((c) => ({ id: c.id, name: c.name, running: c.status === 'running' }));
const ago = (min: number): string => new Date(Date.now() - min * 60_000).toISOString();

let reads: string[] = [];
let events: unknown[] = [];
let failing = new Set<string>();
let hanging = new Set<string>();
let now: AwayRead | undefined;
let prefs: Prefs | undefined;
let write: ((fn: (p: Prefs) => Prefs) => boolean) | undefined;

function Page({ computers = shown }: { computers?: readonly AwayComputer[] }) {
  now = useAway(computers, true);
  const p = usePrefUpdate('hub_home_v1', parsePrefs);
  prefs = p.value;
  write = p.update;
  return null;
}
function Pref() {
  const p = usePrefUpdate('hub_home_v1', parsePrefs);
  write = p.update;
  return null;
}
const where = (r: { target?: { container: { id: string } } | null }): string => wire.find((c) => c.id === r.target?.container.id)?.name ?? '';

beforeEach(() => {
  reads = [];
  events = [];
  failing = new Set();
  hanging = new Set();
  now = undefined;
  prefs = undefined;
  const said = (what: string, body: () => FixtureAnswer): FixtureAnswer => { reads.push(what); return failing.has(what) ? { status: 500, body: {} } : { ...body(), ...(hanging.has(what) ? { delayMs: 3_600_000 } : {}) }; };
  bootFixtureCore({
    rules: [
      reply(containersRoute, () => answers.ok({ data: { computers: wire } })),
      reply(awayRoutes.events, () => said('events', () => answers.ok({ statusCode: 200, data: { events, pagination: { has_more: false } } }))),
      reply(aliasRoutes.list, () => said('links', () => answers.ok({ data: { aliases: [{ id: LINK, alias: 'signup-form', url: 'https://signup-form.example.com', computer_id: ATLAS, port: 3000, program: 'http', enabled: true }] } }))),
      reply(awayRoutes.entries, (r) => said(`schedules ${where(r)}`, () => answers.ok({ entries: [{ id: 'e', name: 'Daily backup', last_run: { status: 'finished', finished_at: ago(where(r) === 'atlas' ? 4 : 5), exit_code: 0 } }], total: 1 }))),
      reply(programRoutes.overview, (r) => said(`programs ${where(r)}`, () => answers.ok({ programs: [] }))),
      reply(botsListRoute, (r) => said(`bots ${where(r)}`, () => ({ status: 200, body: {
        items: where(r) === 'atlas' ? [
          { id: 'support', realm: 'global', name: 'Support', pending_gate: null, last_activity: ago(6) },
          { id: 'ledger', realm: 'global', name: 'Ledger', pending_gate: null, last_activity: ago(60 * 24 * 3) },
        ] : [],
        suspended_count: 0,
        meta: { total: where(r) === 'atlas' ? 2 : 0 },
      } }))),
      reply(awayRoutes.log, (r) => said(`log ${r.path.includes('/support/') ? 'support' : r.path}`, () => answers.ok({ items: [{ seq: 1, at: ago(6), role: 'bot', text: 'All three pages answer.' }], has_more: false }))),
    ],
  });
  queryClient.clear();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('useAway', () => {
  it('asks each running computer once, only the Bot that did something, and never one that is off', async () => {
    render(<Page />, { wrapper: wrap });
    await flush();
    expect([...reads].sort()).toEqual(['bots atlas', 'bots fjord', 'events', 'log support', 'programs atlas', 'programs fjord', 'schedules atlas', 'schedules fjord']);
    expect(now?.away).toMatchObject({ state: 'rows', since: null, whole: true, missing: [] });
    expect(now?.away.rows.map((r) => [r.kind, r.who, r.computer])).toEqual([['runDone', 'Daily backup', 'atlas'], ['runDone', 'Daily backup', 'fjord'], ['said', 'Support', 'atlas']]);
  });

  it('reads the names of the links only when an event is about one', async () => {
    events = [{ id: '1', event_type: 'proxy.alias.enabled', resource_id: LINK, payload: {}, created_at: ago(2) }];
    render(<Page />, { wrapper: wrap });
    await flush();
    expect(reads.filter((r) => r === 'links')).toHaveLength(1);
    expect(now?.away.rows[0]).toMatchObject({ kind: 'linkOn', who: 'signup-form' });
  });

  it('asks nothing for a new account', async () => {
    render(<Page computers={[]} />, { wrapper: wrap });
    await flush();
    expect(now?.away.state).toBe('hidden');
    expect(reads.filter((r) => !r.startsWith('bots'))).toEqual([]);
  });

  it('keeps the mark of this visit once every source answered', async () => {
    const before = Date.now();
    render(<Page />, { wrapper: wrap });
    await flush();
    expect(prefs?.seen?.from).toBeNull();
    expect(prefs?.seen?.at).toBeGreaterThan(before - 60_000);
    expect(prefs?.seen?.at).toBeLessThanOrEqual(Date.now());
  });

  it('names a computer that did not answer, keeps the old mark, and asks only that again', async () => {
    render(<Pref />, { wrapper: wrap });
    await flush();
    const last = Date.now() - 3 * 3_600_000;
    act(() => { write?.((p) => ({ ...p, seen: { at: last, from: null } })); });
    await flush();
    cleanup();
    reads = [];
    failing = new Set(['schedules fjord']);
    render(<Page />, { wrapper: wrap });
    await flush();
    expect(now?.away).toMatchObject({ state: 'rows', since: last, missing: ['fjord'], whole: false });
    expect(prefs?.seen?.at).toBe(last);
    reads = [];
    failing = new Set();
    act(() => now?.again());
    await flush();
    expect(reads).toEqual(['schedules fjord']);
    expect(now?.away).toMatchObject({ since: last, missing: [], whole: true });
    expect(prefs?.seen).toMatchObject({ from: last });
    expect(prefs?.seen?.at).toBeGreaterThan(last + FIRST_LOOK / 12);
  });

  it('names a computer that hangs once its ten seconds are over, instead of reading for as long as it is silent', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    hanging = new Set(['schedules atlas', 'programs atlas', 'schedules fjord']);
    render(<Page />, { wrapper: wrap });
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(ANSWER_MS - 1_000));
    expect(now?.away).toMatchObject({ reading: true, missing: [] });
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(now?.away).toMatchObject({ reading: false, missing: ['atlas', 'fjord'] });
    reads = [];
    hanging = new Set();
    act(() => now?.again());
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect([...reads].sort()).toEqual(['programs atlas', 'schedules atlas', 'schedules fjord']);
    expect(now?.away).toMatchObject({ state: 'rows', missing: [] });
  });
});
