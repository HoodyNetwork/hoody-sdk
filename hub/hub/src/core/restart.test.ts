// A computer restarted because its programs are too old: what is sent, what counts as proof, and how it ends.
import { QueryObserver } from '@tanstack/query-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answers, api, knownVersion, bootFixtureCore, computerLifecycle, computerLifecycleRoute, computerReadRoute, computerStatsRoute, noteComputerRows, queryClient, reply, versionRoute, type FixtureAnswer, type FixtureRule } from './index';
import { restartGroup, beginRestart, cancelRestart, checkRestart, followRestart, offerRestart, resetRestarts, restartHeld, restartTaken, restartTaking, restartView, RESTART_ASK_MS, RESTART_COUNTS_MS, RESTART_DOWN, RESTART_FIRST_MS, RESTART_HELD_MS, RESTART_LOOK_MS, RESTART_OLD, RESTART_REALM_MS, RESTART_STEADY, subscribeRestart } from './restart';
import { REMEMBERED_WAIT_MS, restartOff, restartSilent, watchRestart, RESTART_ENDS_MS, RESTART_OFF_MS } from './restart';
import { askVersions, versionRemembered } from './newVersion';
import { bump, snapshot, type Target } from './ctx';
import { CHANGE_STORE_KEY } from './change-store';

const realTimeout = globalThis.setTimeout;

// Another computer in each test: core keeps a change whose answer got lost from one test to the next, and a press then rightly
// follows that one and sends nothing.
let n = 0;
let id: string;
let target: Target;

let sent: string[];
/** The computers those went to, in the same order. */
let sentTo: string[];
let agent: 'old' | 'new' | 'down' | 'fails' | 'cut';
/** So long each answer about the agent is held back. */
let held: number;
let answer: () => FixtureAnswer;
/** How often the agent was asked what it can do. */
let looked: number;
const version = (feeds: boolean): FixtureAnswer => answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: feeds ? [{ name: 'feeds', supported: true, available: true }] : [] });

const current = reply(computerStatsRoute, answers.ok({ data: {
  hoody_programs: { running_version: '20261228-124500', available_version: '20261228-124500', update_ready: false },
} }));

const rules = (): FixtureRule[] => [
  reply(computerStatsRoute, answers.ok({ data: {
    hoody_programs: { running_version: '20261224-101112', available_version: '20261228-124500', update_ready: true },
  } })),
  reply(computerLifecycleRoute, (r) => { const [to, op] = r.path.split('/').slice(-2); sent.push(op ?? ''); sentTo.push(to ?? ''); return answer(); }),
  reply(versionRoute, () => {
    looked++;
    return { ...(agent === 'cut' ? { network: true } : agent === 'down' ? answers.pending5xx() : agent === 'fails' ? answers.pending5xx(500) : version(agent === 'new')), delayMs: held };
  }),
];
const asks = async (n = 1): Promise<void> => { for (let i = 0; i < n; i++) await vi.advanceTimersByTimeAsync(RESTART_ASK_MS + 10); };

beforeEach(async () => {
  id = String(++n).padStart(24, 'a');
  target = { project: { id: '1'.repeat(24) }, container: { id, server_name: 'sg-1' } };
  sent = [];
  sentTo = [];
  agent = 'old';
  held = 0;
  looked = 0;
  answer = () => answers.ok({ status: 'success', data: {} });
  await bootFixtureCore({ rules: rules() });
  expect(restartHeld(id)).toBeNull();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  resetRestarts();
  vi.useRealTimers();
});

describe('a new version that only an earlier visit knows of', () => {
  /** The next visit on the same device: what this computer says itself comes after `delayMs`. */
  const nextVisit = async (ready: boolean, delayMs: number) => {
    await api(computerStatsRoute, { params: { id } });
    await bootFixtureCore({ keepStorage: true, rules: [reply(computerStatsRoute, () => ({ ...answers.ok({ data: {
      hoody_programs: { running_version: '20261224-101112', available_version: '20261228-124500', update_ready: ready },
    } }), delayMs })), ...rules()] });
    expect(knownVersion(id)).toBeUndefined();
    expect(versionRemembered(id)).toBe(true);
  };

  it('restarts nothing when the computer then says that it is up to date', async () => {
    await nextVisit(false, 6_000);
    void beginRestart(target, 'restart', null, { update: true });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'looking' });
    await vi.advanceTimersByTimeAsync(1_500);
    expect(restartView(id)).toMatchObject({ at: 'ready', current: true });
    await asks(5);
    expect(sent).toEqual([]);
    expect(versionRemembered(id)).toBe(false);
  });

  it('is restarted as soon as the computer has said so itself', async () => {
    await nextVisit(true, 6_000);
    void beginRestart(target, 'restart', null, { update: true });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(1_500);
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
  });

  it('without an answer within ten seconds nothing was sent, and the person\'s next press restarts it', async () => {
    await nextVisit(true, 60 * 60_000);
    void beginRestart(target, 'restart', null, { update: true });
    await vi.advanceTimersByTimeAsync(REMEMBERED_WAIT_MS - 500);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'looking' });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(restartView(id)).toEqual({ at: 'notSent' });
    expect(sent).toEqual([]);
    // The place it was pressed in still stands, with Retry.
    expect(versionRemembered(id)).toBe(true);
    void beginRestart(target, 'restart', null, { update: true });
    await vi.advanceTimersByTimeAsync(5_000);
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
  });

  /** The question before the press has asked the computer already; each read answers as `reads` says, in turn. */
  const askedBefore = async (reads: readonly { ready: boolean | null; delayMs: number }[]) => {
    await api(computerStatsRoute, { params: { id } });
    let asked = 0;
    await bootFixtureCore({ keepStorage: true, rules: [reply(computerStatsRoute, () => {
      const { ready, delayMs } = reads[Math.min(asked++, reads.length - 1)]!;
      return { ...(ready === null ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ data: {
        hoody_programs: { running_version: '20261224-101112', available_version: '20261228-124500', update_ready: ready },
      } })), delayMs };
    }), ...rules()] });
    askVersions([id]);
    await vi.advanceTimersByTimeAsync(500);
    return () => asked;
  };

  it('the answer that the question before the press asked for counts: no second read takes its place', async () => {
    const asked = await askedBefore([{ ready: true, delayMs: 3_000 }, { ready: null, delayMs: 100 }]);
    void beginRestart(target, 'restart', null, { update: true });
    await vi.advanceTimersByTimeAsync(4_000);
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
    expect(asked()).toBe(1);
  });

  it('that read fails: the computer is asked once more, and its answer decides', async () => {
    const asked = await askedBefore([{ ready: null, delayMs: 3_000 }, { ready: false, delayMs: 100 }]);
    void beginRestart(target, 'restart', null, { update: true });
    await vi.advanceTimersByTimeAsync(4_000);
    await vi.waitFor(() => expect(restartView(id)).toMatchObject({ at: 'ready', current: true }));
    expect(asked()).toBe(2);
    expect(sent).toEqual([]);
  });

  it('that read hangs: after four seconds the computer itself is asked, and its answer decides', async () => {
    const asked = await askedBefore([{ ready: true, delayMs: 60 * 60_000 }, { ready: false, delayMs: 100 }]);
    void beginRestart(target, 'restart', null, { update: true });
    await vi.advanceTimersByTimeAsync(3_000);
    expect(asked()).toBe(1);
    await vi.advanceTimersByTimeAsync(2_000);
    await vi.waitFor(() => expect(restartView(id)).toMatchObject({ at: 'ready', current: true }));
    expect(asked()).toBe(2);
    expect(sent).toEqual([]);
  });

  it('every read hangs: nothing goes out, and the next press asks anew and goes by the answer', async () => {
    const asked = await askedBefore([{ ready: true, delayMs: 60 * 60_000 }, { ready: true, delayMs: 60 * 60_000 }, { ready: false, delayMs: 100 }]);
    void beginRestart(target, 'restart', null, { update: true });
    await vi.advanceTimersByTimeAsync(REMEMBERED_WAIT_MS + 500);
    expect(restartView(id)).toEqual({ at: 'notSent' });
    const before = asked();
    void beginRestart(target, 'restart', null, { update: true });
    await vi.advanceTimersByTimeAsync(1_000);
    await vi.waitFor(() => expect(restartView(id)).toMatchObject({ at: 'ready', current: true }));
    expect(asked()).toBe(before + 1);
    expect(sent).toEqual([]);
  });

  it('the place is left while the press waits for that read: nobody asks again when it ends', async () => {
    const asked = await askedBefore([{ ready: null, delayMs: 3_000 }, { ready: true, delayMs: 100 }]);
    const owner = new AbortController();
    void beginRestart(target, 'restart', null, { update: true, signal: owner.signal });
    await vi.advanceTimersByTimeAsync(1_000);
    owner.abort();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(asked()).toBe(1);
    expect(sent).toEqual([]);
  });

  it('what was remembered ended while the question stood open (another tab took it out): the computer is asked all the same', async () => {
    await nextVisit(false, 100);
    const at = Object.keys(localStorage).find((k) => k.includes('versionsReady'))!;
    localStorage.setItem(at, '{}');
    window.dispatchEvent(new StorageEvent('storage', { key: at, storageArea: localStorage }));
    expect(versionRemembered(id)).toBe(false);
    void beginRestart(target, 'restart', null, { update: true });
    await vi.advanceTimersByTimeAsync(1_000);
    await vi.waitFor(() => expect(restartView(id)).toMatchObject({ at: 'ready', current: true }));
    expect(sent).toEqual([]);
  });

  it.each([['says that it is up to date', 100], ['says nothing', 60 * 60_000]] as const)('a Restart for another reason (a computer that failed) goes out at once, also when the computer %s', async (_what, delayMs) => {
    await nextVisit(false, delayMs);
    held = 500;
    void beginRestart(target, 'restart', null);
    await vi.advanceTimersByTimeAsync(2_000);
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
  });

  it('the window for several says the same of each', async () => {
    await nextVisit(false, 1_000);
    const steps: unknown[] = [];
    const group = restartGroup([target], () => knownVersion(id)?.programs?.ready !== false, (_c, step) => steps.push(step));
    await vi.advanceTimersByTimeAsync(10_000);
    await group;
    expect(steps).toEqual(['looking', 'current']);
    expect(sent).toEqual([]);
  });
});

describe('a press that never got to leave (another tab holds the lock and hangs)', () => {
  /** The tabs' lock is taken until `free` is called. */
  function taken(): () => void {
    const real = (navigator.locks as unknown as { request: (...a: unknown[]) => Promise<unknown> }).request;
    let free: () => void = () => undefined;
    const gate = new Promise<void>((r) => { free = r; });
    Object.defineProperty(navigator, 'locks', { configurable: true, writable: true, value: { request: (...a: unknown[]) => gate.then(() => real(...a)) } });
    return free;
  }
  /** Real turns: the checksum and the lock take real time, whatever the set clock says. */
  const settle = async (): Promise<void> => { for (let i = 0; i < 20; i++) { await new Promise((r) => { realTimeout(r, 5); }); await vi.advanceTimersByTimeAsync(1); } };

  it('is withdrawn after two minutes: it says "not sent", never goes out later, and the next press does', async () => {
    const next: Target = { project: target.project, container: { id: 'c'.repeat(24), server_name: 'sg-1' } };
    const free = taken();
    const steps: unknown[] = [];
    const group = restartGroup([target, next], () => true, (c, step, why) => steps.push([c, step, why]));
    await settle();
    await vi.advanceTimersByTimeAsync(RESTART_FIRST_MS + 1_000);
    await group;
    expect(sent).toEqual([]);
    expect(restartView(id)).toEqual({ at: 'notSent' });
    expect(steps).toEqual([[id, 'looking', undefined], [id, 'restarting', undefined], [id, 'notSent', undefined], [next.container.id, 'skipped', { id, step: 'notSent' }]]);
    // The lock still hangs: another press can't go out either, and says the same.
    await beginRestart(target, 'restart', null);
    expect(restartView(id)).toEqual({ at: 'notSent' });
    free();
    await settle();
    expect(sent).toEqual([]);
    expect(restartHeld(id)).toBeNull();
    // Nothing of the withdrawn press is left: the person's next one is sent, once.
    void beginRestart(target, 'restart', null);
    await vi.waitFor(() => expect(sent).toEqual(['restart']), { timeout: 5_000 });
    await settle();
    expect(sent).toEqual(['restart']);
  });

  it('is withdrawn when the place that pressed is closed', async () => {
    const free = taken();
    const place = new AbortController();
    void beginRestart(target, 'restart', null, { signal: place.signal });
    await settle();
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting' });
    place.abort();
    expect(restartView(id)).toEqual({ at: 'idle' });
    free();
    await settle();
    expect(sent).toEqual([]);
    expect(restartHeld(id)).toBeNull();
  });

  it('another tab restarted it first: that one is watched, and never called "not sent"', async () => {
    // What a tab stores while its restart is out, taken from one of our own.
    let reply: (a: FixtureAnswer) => void = () => undefined;
    answer = () => new Promise<FixtureAnswer>((r) => { reply = r; }) as unknown as FixtureAnswer;
    void beginRestart(target, 'restart', null);
    await vi.waitFor(() => expect(sent).toEqual(['restart']), { timeout: 5_000 });
    const stored = localStorage.getItem(CHANGE_STORE_KEY)!.replace(/"tab":"[^"]*"/g, '"tab":"another"');
    expect(stored).toContain('"tab":"another"');
    reply(answers.ok({ status: 'success', data: {} }));
    await settle();
    resetRestarts();
    expect(restartHeld(id)).toBeNull();
    sent = [];

    const free = taken();
    const place = new AbortController();
    void beginRestart(target, 'restart', null, { signal: place.signal });
    await settle();
    localStorage.setItem(CHANGE_STORE_KEY, stored);
    agent = 'down';
    free();
    await settle();
    expect(restartView(id)).toMatchObject({ at: 'working', elsewhere: true });
    // Its own clock and its own place no longer count.
    place.abort();
    await vi.advanceTimersByTimeAsync(RESTART_FIRST_MS + 1_000);
    expect(restartView(id)).toMatchObject({ at: 'working', elsewhere: true });
    expect(sent).toEqual([]);
  });

  /** The answer about the computer: when it was started, and that a newer version waits. */
  const startedAt = (at: () => number | null): FixtureRule => reply(computerStatsRoute, () => answers.ok({ data: {
    started_at: at() === null ? null : new Date(at()!).toISOString(), started_at_exact: at() !== null,
    hoody_programs: { running_version: '20261224-101112', available_version: '20261228-124500', update_ready: true },
  } }));

  it.each([['the start time was known at the press', true], ['nothing was known at the press', false]] as const)('somebody restarted it while the press waited: nothing is sent, and it says so (%s)', async (_what, known) => {
    let at = Date.now() - 3_600_000;
    await bootFixtureCore({ rules: [startedAt(() => at), ...rules()] });
    if (known) await api(computerStatsRoute, { params: { id } });
    const free = taken();
    const steps: unknown[] = [];
    const next: Target = { project: target.project, container: { id: 'd'.repeat(24), server_name: 'sg-1' } };
    const group = restartGroup([target, next], () => true, (c, step) => steps.push([c, step]));
    await settle();
    await vi.advanceTimersByTimeAsync(30_000);
    at = Date.now() - 10_000;
    const seen: unknown[] = [];
    const off = subscribeRestart(() => { seen.push(restartView(id)); });
    free();
    await vi.waitFor(() => expect(seen).toContainEqual({ at: 'working', op: 'restart', doing: 'checking', elsewhere: true, restarted: true }), { timeout: 5_000 });
    await vi.waitFor(() => expect(steps).toContainEqual([id, 'returned']), { timeout: 5_000 });
    off();
    expect(restartView(id)).toMatchObject({ at: 'ready', restarted: true });
    // Nothing went to this one. The next computer's turn may have begun already, so the whole list is no answer here.
    expect(sentTo).not.toContain(id);
    expect(restartHeld(id)).toBeNull();
    // The next computer of the group has not been restarted by anybody: its turn comes.
    await vi.waitFor(() => expect(sentTo).toEqual([next.container.id]), { timeout: 5_000 });
    expect(sent).toEqual(['restart']);
    resetRestarts();
    await group.catch(() => undefined);
  });

  it.each<[string, () => number | null]>([
    ['it runs since long before', () => Date.now() - 3_600_000],
    ['its start is not known', () => null],
  ])('a press that waited and finds that nobody restarted it goes out, once (%s)', async (_what, at) => {
    await bootFixtureCore({ rules: [startedAt(at), ...rules()] });
    const free = taken();
    void beginRestart(target, 'restart', null);
    await settle();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(sent).toEqual([]);
    free();
    await vi.waitFor(() => expect(sent).toEqual(['restart']), { timeout: 5_000 });
    await settle();
    expect(sent).toEqual(['restart']);
  });

  it('a look that hangs does not hold the press for longer than four seconds', async () => {
    await bootFixtureCore({ rules: [reply(computerStatsRoute, () => ({ ...answers.ok({ data: {} }), delayMs: 60_000 })), ...rules()] });
    const free = taken();
    void beginRestart(target, 'restart', null);
    await settle();
    await vi.advanceTimersByTimeAsync(30_000);
    free();
    await settle();
    expect(sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(4_100);
    await vi.waitFor(() => expect(sent).toEqual(['restart']), { timeout: 5_000 });
  });

  it('the laptop sleeps for an hour during that look: nothing goes out after it wakes', async () => {
    await bootFixtureCore({ rules: [reply(computerStatsRoute, () => ({ ...answers.ok({ data: {} }), delayMs: 60_000 })), ...rules()] });
    const free = taken();
    void beginRestart(target, 'restart', null);
    await settle();
    await vi.advanceTimersByTimeAsync(30_000);
    free();
    await settle();
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting' });
    // Only the date goes on, as while it sleeps: no timer has run.
    vi.setSystemTime(Date.now() + 60 * 60_000);
    await vi.advanceTimersByTimeAsync(4_100);
    await settle();
    expect(restartView(id)).toEqual({ at: 'notSent' });
    expect(sent).toEqual([]);
    expect(restartHeld(id)).toBeNull();
  });

  it('one that left just before the end is neither withdrawn nor sent twice', async () => {
    const free = taken();
    let reply: (a: FixtureAnswer) => void = () => undefined;
    answer = () => new Promise<FixtureAnswer>((r) => { reply = r; }) as unknown as FixtureAnswer;
    void beginRestart(target, 'restart', null);
    await settle();
    await vi.advanceTimersByTimeAsync(RESTART_FIRST_MS - 10_000);
    expect(sent).toEqual([]);
    free();
    await vi.waitFor(() => expect(sent).toEqual(['restart']), { timeout: 5_000 });
    await vi.advanceTimersByTimeAsync(11_000);
    // It may have arrived: it is watched on, not "not sent".
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting' });
    reply(answers.ok({ status: 'success', data: {} }));
    await settle();
    expect(sent).toEqual(['restart']);
  });
});

it('Cancel while the press waits for the computer, a look still under way: nothing goes out, also once it answers', async () => {
  agent = 'down';
  void beginRestart(target, 'restart', null);
  await vi.waitFor(() => expect(restartView(id)).toMatchObject({ at: 'working', doing: 'waiting' }), { timeout: 5_000 });
  held = 2_000;
  const before = looked;
  await asks();
  expect(looked).toBe(before + 1);
  cancelRestart(id);
  expect(restartView(id)).toEqual({ at: 'idle' });
  agent = 'old';
  held = 0;
  await vi.advanceTimersByTimeAsync(RESTART_FIRST_MS + 5_000);
  expect(sent).toEqual([]);
  expect(restartView(id)).toEqual({ at: 'idle' });
  expect(restartHeld(id)).toBeNull();
});

it('Cancel does nothing to a restart that was sent', async () => {
  void beginRestart(target, 'restart', null);
  await vi.waitFor(() => expect(sent).toEqual(['restart']), { timeout: 5_000 });
  cancelRestart(id);
  expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting' });
});

describe('a restart that brings the new version', () => {
  it('is sent once, and says restarting, starting, then ready', async () => {
    await api(computerStatsRoute, { params: { id } });
    expect(knownVersion(id)?.programs?.ready).toBe(true);
    const press = beginRestart(target, 'restart', 'feeds');
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'looking', elsewhere: false });
    void beginRestart(target, 'restart', 'feeds');
    await press;
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting', elsewhere: false });
    agent = 'down';
    await asks(RESTART_DOWN);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'starting' });
    agent = 'new';
    await asks();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(restartView(id).at).toBe('ready');
    expect(knownVersion(id)).toBeUndefined();
    expect(sent).toEqual(['restart']);
  });
});

describe('a program that comes up later than the agent', () => {
  it('a read that found nobody there is sent again by itself; one that was refused is not', async () => {
    const { account } = snapshot();
    const reads = { late: 0, refused: 0 };
    const observe = (name: keyof typeof reads, answer: () => Promise<unknown>) =>
      new QueryObserver(queryClient, { queryKey: ['hub', account, name, id], queryFn: () => { reads[name]++; return answer(); } }).subscribe(() => undefined);
    await beginRestart(target, 'start', null);
    agent = 'new';
    let up = false;
    const offs = [
      observe('late', () => (up ? Promise.resolve('here') : Promise.reject({ status: 502 }))),
      observe('refused', () => Promise.reject({ status: 403 })),
    ];
    await asks(2);
    await vi.advanceTimersByTimeAsync(100);
    expect(restartView(id).at).toBe('ready');
    const { refused } = reads;
    up = true;
    await vi.advanceTimersByTimeAsync(5_000);
    expect(queryClient.getQueryData(['hub', account, 'late', id])).toBe('here');
    const { late } = reads;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(reads).toEqual({ late, refused });
    offs.forEach((off) => off());
  });
});

describe('a computer whose server is not known', () => {
  let status: string;
  const nowhere = (): Target => ({ project: target.project, container: { id } });
  const one = (): FixtureRule => reply(computerReadRoute, () => answers.ok({ data: { id, status } }));

  it('started: it is over as soon as the account says that it runs, and its agent is never asked', async () => {
    status = 'starting';
    await bootFixtureCore({ rules: [one(), ...rules()] });
    await beginRestart(nowhere(), 'start', null);
    await asks(3);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'starting' });
    status = 'running';
    await asks(2);
    expect(restartView(id)).toEqual({ at: 'idle' });
    expect(sent).toEqual(['start']);
    expect(looked).toBe(0);
  });
  it('started, and the list names its server meanwhile: the agent there is asked, and it is ready', async () => {
    status = 'starting';
    agent = 'new';
    await bootFixtureCore({ rules: [one(), ...rules()] });
    await beginRestart(nowhere(), 'start', null);
    await asks();
    expect(looked).toBe(0);
    noteComputerRows(snapshot().account, [{ id, server_name: 'sg-2' }]);
    await asks(2);
    expect(looked).toBeGreaterThan(0);
    expect(restartView(id).at).toBe('ready');
  });
  it('restarted elsewhere: running from before proves nothing right away', async () => {
    status = 'running';
    await bootFixtureCore({ rules: [one(), ...rules()] });
    followRestart(nowhere(), 'restart', null);
    await asks(RESTART_STEADY - 2);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting' });
    await asks(4);
    expect(restartView(id)).toEqual({ at: 'idle' });
  });
  it('restarted here: nobody can be asked whether it is down, so the press goes out', async () => {
    await beginRestart(nowhere(), 'restart', 'feeds');
    expect(sent).toEqual(['restart']);
    expect(looked).toBe(0);
  });
  /** Off and on again, until the wait is over, and then the real time that freeing a held change takes. */
  const offAndOn = async (): Promise<void> => {
    status = 'stopped';
    await asks(2);
    status = 'running';
    await asks(2);
    expect(restartView(id)).toEqual({ at: 'idle' });
    for (let i = 0; i < 20; i++) { await new Promise((r) => { realTimeout(r, 5); }); await vi.advanceTimersByTimeAsync(1); }
  };
  it('its own lost answer is settled once it is back: nobody has to check it any more', async () => {
    status = 'running';
    await bootFixtureCore({ rules: [one(), ...rules()] });
    answer = () => answers.pending5xx();
    await beginRestart(nowhere(), 'restart', null);
    expect(restartHeld(id)).toBe('restart');
    await offAndOn();
    expect(restartHeld(id)).toBeNull();
  });
  it('a press that was refused only waits: the lost answer of another press stays to be checked', async () => {
    status = 'running';
    await bootFixtureCore({ rules: [one(), ...rules()] });
    answer = () => answers.refused(409, 'COMPUTER_OPERATION_IN_PROGRESS');
    await beginRestart(nowhere(), 'restart', null);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'busy' });
    expect(restartHeld(id)).toBeNull();
    answer = () => answers.pending5xx();
    await computerLifecycle.forPage('computers').run({ id, op: 'restart' });
    expect(restartHeld(id)).toBe('restart');
    await offAndOn();
    expect(restartHeld(id)).toBe('restart');
    expect(sent).toEqual(['restart', 'restart']);
  });
});

describe('a restart that changes nothing', () => {
  it('the old agent still talking right after the press proves nothing', async () => {
    await beginRestart(target, 'restart', 'feeds');
    await asks(RESTART_OLD + 1);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting' });
  });
  it('down, back and still too old: says so and forgets the version', async () => {
    await api(computerStatsRoute, { params: { id } });
    expect(knownVersion(id)?.programs?.ready).toBe(true);
    await beginRestart(target, 'restart', 'feeds');
    agent = 'down';
    await asks(RESTART_DOWN);
    agent = 'old';
    await asks();
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'checking' });
    await asks(RESTART_OLD);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(restartView(id)).toEqual({ at: 'old' });
    expect(knownVersion(id)).toBeUndefined();
  });
  it('one missed answer is not "it was down": the old agent after it proves nothing', async () => {
    await beginRestart(target, 'restart', 'feeds');
    agent = 'down';
    await asks();
    agent = 'old';
    await asks(RESTART_OLD + 1);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting' });
  });
  it('done by the server and never seen down: a minute of answers counts', async () => {
    await beginRestart(target, 'restart', 'feeds');
    await asks(RESTART_STEADY + 1);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(restartView(id)).toEqual({ at: 'old' });
  });
  it('a place without a capability to wait for reads again, and "too old" after that is the server', async () => {
    await beginRestart(target, 'restart', null);
    agent = 'down';
    await asks(RESTART_DOWN);
    agent = 'old';
    await asks();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(restartView(id).at).toBe('ready');
    restartTaken(id);
    expect(restartView(id)).toEqual({ at: 'old' });
  });
});

describe('a restart that does not happen, or is not known', () => {
  it('refused: nothing is watched, and the reason is kept', async () => {
    answer = () => answers.refused(403, 'FORBIDDEN');
    await beginRestart(target, 'restart', 'feeds');
    expect(restartView(id)).toMatchObject({ at: 'refused', error: { status: 403 } });
    await checkRestart(target, 'feeds');
    expect(restartView(id)).toEqual({ at: 'idle' });
  });
  it('no answer for five minutes: slow, and Check again asks at once', async () => {
    await api(computerStatsRoute, { params: { id } });
    await beginRestart(target, 'restart', 'feeds');
    expect(knownVersion(id)?.programs?.ready).toBe(true);
    agent = 'down';
    await vi.advanceTimersByTimeAsync(RESTART_ENDS_MS - 2 * RESTART_ASK_MS);
    // A list read in the middle of it says "starting": it is read again, or the top bar would keep saying so.
    const list = ['hub', snapshot().account, 'base', '', 'GET base /computers'];
    queryClient.setQueryData(list, {});
    expect(queryClient.getQueryState(list)?.isInvalidated).toBe(false);
    await asks(3);
    expect(restartView(id)).toEqual({ at: 'slow' });
    await vi.waitFor(() => expect(queryClient.getQueryState(list)?.isInvalidated).toBe(true));
    expect(knownVersion(id)).toBeUndefined();
    agent = 'new';
    await checkRestart(target, 'feeds');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(restartView(id).at).toBe('ready');
    expect(sent).toEqual(['restart']);
  });
  it('its answer got lost, and it did restart: followed until it is back, and never sent again', async () => {
    answer = () => answers.pending5xx();
    await beginRestart(target, 'restart', 'feeds');
    expect(restartView(id).at).toBe('working');
    await beginRestart(target, 'restart', 'feeds');
    agent = 'down';
    await asks(RESTART_DOWN);
    agent = 'new';
    await asks();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(restartView(id).at).toBe('ready');
    expect(sent).toEqual(['restart']);
    // Proven, so its held change is freed: the next press sends again.
    await vi.waitFor(() => expect(restartHeld(id)).toBeNull());
    resetRestarts();
    // Too old once more: a press on a current agent would rightly send nothing.
    agent = 'old';
    await beginRestart(target, 'restart', 'feeds');
    expect(sent).toEqual(['restart', 'restart']);
  });
  it('its answer got lost, and nobody saw it restart: that is not called restarted, and no second one goes out', async () => {
    answer = () => answers.pending5xx();
    await beginRestart(target, 'restart', 'feeds');
    await asks(RESTART_STEADY + 1);
    expect(restartView(id)).toEqual({ at: 'slow' });
    await beginRestart(target, 'restart', 'feeds');
    expect(restartView(id)).toMatchObject({ at: 'working', elsewhere: true });
    expect(sent).toEqual(['restart']);
  });
  it('slow is not said for ever: after a while the place speaks for itself again', async () => {
    await beginRestart(target, 'restart', 'feeds');
    expect(sent).toEqual(['restart']);
    expect(restartHeld(id)).toBeNull();
    agent = 'down';
    await vi.advanceTimersByTimeAsync(RESTART_ENDS_MS);
    expect(restartView(id)).toEqual({ at: 'slow' });
    await vi.advanceTimersByTimeAsync(RESTART_COUNTS_MS);
    expect(restartView(id)).toEqual({ at: 'idle' });
  });
  it('while core holds the change, slow stays: nothing calls it "already restarting" again', async () => {
    answer = () => answers.pending5xx();
    await beginRestart(target, 'restart', 'feeds');
    await asks(RESTART_STEADY + 1);
    await vi.advanceTimersByTimeAsync(2 * RESTART_COUNTS_MS);
    expect(restartHeld(id)).toBe('restart');
    expect(restartView(id)).toEqual({ at: 'slow' });
  });
  it('the page is loaded again long after an answer got lost: slow at once, never "already restarting"; a young one is followed', async () => {
    answer = () => answers.pending5xx();
    await beginRestart(target, 'restart', 'feeds');
    // A reload: core still holds the change, the journey is gone.
    resetRestarts();
    followRestart(target, 'restart', 'feeds');
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting', elsewhere: true });
    resetRestarts();
    await vi.advanceTimersByTimeAsync(RESTART_HELD_MS + 1_000);
    expect(restartHeld(id)).toBe('restart');
    followRestart(target, 'restart', 'feeds');
    expect(restartView(id)).toEqual({ at: 'slow' });
    // Check again says what it does, and finds a computer that came back meanwhile.
    void checkRestart(target, 'feeds');
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'checking' });
    agent = 'new';
    await asks();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(restartView(id).at).toBe('ready');
    expect(sent).toEqual(['restart']);
  });
  it('"Check again" on this page\'s own restart does not call it somebody else\'s', async () => {
    await beginRestart(target, 'restart', 'feeds');
    agent = 'down';
    await vi.advanceTimersByTimeAsync(RESTART_ENDS_MS);
    await checkRestart(target, 'feeds');
    expect(restartView(id)).toMatchObject({ at: 'working', elsewhere: false });
  });
  it('another realm of the same account: the restart is followed on, and no second one is offered', async () => {
    await beginRestart(target, 'restart', 'feeds');
    agent = 'down';
    bump('switch');
    await asks(RESTART_DOWN);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'starting' });
    agent = 'new';
    await asks();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(restartView(id).at).toBe('ready');
    expect(sent).toEqual(['restart']);
  });
  it('two places read again: the faster one does not end it for the other', async () => {
    await beginRestart(target, 'restart', 'feeds');
    agent = 'new';
    await asks();
    await vi.advanceTimersByTimeAsync(5_000);
    const [one, two] = [restartTaking(id), restartTaking(id)];
    one();
    one();
    expect(restartView(id).at).toBe('ready');
    two();
    expect(restartView(id)).toEqual({ at: 'old' });
  });
  it('sent by somebody else: it is watched and nothing is sent', async () => {
    followRestart(target, 'restart', 'feeds');
    expect(restartView(id)).toMatchObject({ at: 'working', elsewhere: true });
    agent = 'down';
    await asks(RESTART_DOWN);
    agent = 'new';
    await asks();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(restartView(id).at).toBe('ready');
    expect(sent).toEqual([]);
  });
  it('watched and never seen to restart, and nobody holds one (it was refused there): Restart is offered again, and nothing is called too old', async () => {
    followRestart(target, 'restart', 'feeds');
    await asks(RESTART_STEADY + 1);
    expect(restartView(id)).toEqual({ at: 'idle' });
    expect(sent).toEqual([]);
  });
});

// Another browser, or another person: no storage and no channel tells this page of it.
describe('restarted elsewhere while a place calls it too old', () => {
  const later = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
  const front = async (state: 'hidden' | 'visible'): Promise<void> => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
    document.dispatchEvent(new Event('visibilitychange'));
    await later(50);
  };
  afterEach(() => { vi.restoreAllMocks(); });

  it('in view: found by itself at a calm pace, and nothing is sent', async () => {
    offerRestart(target, 'feeds');
    await later(50);
    expect(looked).toBe(1);
    await later(RESTART_LOOK_MS + 50);
    expect(looked).toBe(2);
    expect(restartView(id)).toEqual({ at: 'idle' });
    agent = 'new';
    await later(RESTART_LOOK_MS + 5_000);
    expect(restartView(id).at).toBe('ready');
    expect(sent).toEqual([]);
  });
  it('the agent answers as before, or not at all: nobody calls it restarted', async () => {
    offerRestart(target, 'feeds');
    await later(3 * RESTART_LOOK_MS);
    agent = 'down';
    await later(3 * RESTART_LOOK_MS);
    expect(looked).toBeGreaterThan(5);
    expect(restartView(id)).toEqual({ at: 'idle' });
    expect(sent).toEqual([]);
  });
  // The server takes that time from its own /proc entry of the computer, and it moves on by itself.
  it('the computer\'s stats name a later start each time they are read: that is no restart, and the press still restarts it', async () => {
    let read = 0;
    await bootFixtureCore({ rules: [reply(computerStatsRoute, () => answers.ok({ data: { started_at: new Date(Date.UTC(2026, 11, 25, 9, read++)).toISOString() } })), ...rules()] });
    const seen = new Set<string>();
    const off = subscribeRestart(() => seen.add(restartView(id).at));
    offerRestart(target, 'feeds');
    await later(3 * RESTART_LOOK_MS);
    await front('hidden');
    await front('visible');
    await later(5_000);
    expect(looked).toBeGreaterThan(3);
    expect(restartView(id)).toEqual({ at: 'idle' });
    expect([...seen].filter((at) => at !== 'idle')).toEqual([]);
    await beginRestart(target, 'restart', 'feeds');
    expect(sent).toEqual(['restart']);
    off();
  });
  it('not in view: nothing is asked; coming to the front looks at once', async () => {
    offerRestart(target, 'feeds');
    await later(50);
    await front('hidden');
    agent = 'new';
    await later(3 * RESTART_LOOK_MS);
    expect(looked).toBe(1);
    expect(restartView(id)).toEqual({ at: 'idle' });
    await front('visible');
    expect(looked).toBeGreaterThan(1);
    await later(5_000);
    expect(restartView(id).at).toBe('ready');
    expect(sent).toEqual([]);
  });
  it('the press looks first: an agent that can do it by now is not restarted again', async () => {
    offerRestart(target, 'feeds');
    await later(50);
    agent = 'new';
    await beginRestart(target, 'restart', 'feeds');
    await later(5_000);
    expect(restartView(id).at).toBe('ready');
    expect(sent).toEqual([]);
  });
  it.each([
    ['is as old as before', 'old', 'feeds'],
    ['belongs to a place that does not say what it waits for', 'new', null],
    ['answers with an error of its own', 'fails', 'feeds'],
  ] as const)('the press restarts it all the same when the agent %s', async (_why, now, needs) => {
    agent = now;
    await beginRestart(target, 'restart', needs);
    expect(sent).toEqual(['restart']);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting', elsewhere: false });
  });
  // The programs of a computer that another person restarted are only coming up: a second restart would cut them again.
  it.each([['names what it waits for', 'feeds'], ['judges for itself', null]] as const)('down at the press, and it comes back: nothing is sent, and the place that %s goes on', async (_what, needs) => {
    if (!needs) await bootFixtureCore({ rules: [current, ...rules()] });
    agent = 'down';
    await beginRestart(target, 'restart', needs);
    // Nobody knows yet that it is a restart, so it is not called one.
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'waiting', elsewhere: false });
    await asks(RESTART_DOWN);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'waiting' });
    agent = 'new';
    await asks();
    await later(5_000);
    expect(restartView(id).at).toBe('ready');
    expect(sent).toEqual([]);
  });
  it.each(['feeds', null])('down at the press and back as old as before (%s): the first answer sends once', async (needs) => {
    agent = 'down';
    await beginRestart(target, 'restart', needs);
    await asks(RESTART_DOWN);
    expect(sent).toEqual([]);
    expect(restartOff(id)).toBeNull();
    agent = 'old';
    await asks();
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting', elsewhere: false });
    await beginRestart(target, 'restart', needs);
    await asks(RESTART_OLD);
    expect(sent).toEqual(['restart']);
    expect(restartView(id)).toMatchObject({ doing: 'restarting' });
  });

  it.each(['waiting', 'reading', 'right lost', 'account changed'])('only the original place can keep the press alive: %s', async (when) => {
    const owner = new AbortController();
    const other = new AbortController();
    let open = true;
    let reads = 0;
    await bootFixtureCore({ rules: [reply(computerStatsRoute, () => {
      reads++;
      return answers.ok({ data: { hoody_programs: {
        running_version: '20261224-101112', available_version: '20261228-124500', update_ready: true,
      } } }, 2_000);
    }), ...rules()] });
    agent = 'down';
    await beginRestart(target, 'restart', null, { signal: owner.signal, open: () => open });
    await beginRestart(target, 'restart', null, { signal: other.signal });
    expect(restartView(id)).toMatchObject({ doing: 'waiting' });
    if (when === 'waiting') owner.abort();
    agent = 'old';
    await asks();
    expect(reads).toBe(when === 'waiting' ? 0 : 1);
    if (when === 'reading') owner.abort();
    if (when === 'right lost') open = false;
    if (when === 'account changed') bump('account');
    await later(RESTART_FIRST_MS);
    expect(sent).toEqual([]);
    expect(restartView(id)).toEqual({ at: 'idle' });
  });

  it('closing only the second place does not cancel or repeat the first restart', async () => {
    agent = 'down';
    const other = new AbortController();
    await beginRestart(target, 'restart', 'feeds', { signal: new AbortController().signal });
    await beginRestart(target, 'restart', null, { signal: other.signal });
    other.abort();
    agent = 'old';
    await asks();
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
    await asks(2);
    expect(sent).toEqual(['restart']);
  });

  it('a restart under the lifecycle lock during the wait takes over even if it ends before the next look', async () => {
    agent = 'down';
    await beginRestart(target, 'restart', 'feeds');
    await computerLifecycle.forPage('computers').run({ id, op: 'restart' });
    expect(restartView(id)).toMatchObject({ doing: 'restarting', elsewhere: true });
    agent = 'old';
    await asks(RESTART_OLD + 1);
    expect(sent).toEqual(['restart']);
  });

  it('a failed new read cannot use the old update as permission to send', async () => {
    let fail = false;
    await bootFixtureCore({ rules: [reply(computerStatsRoute, answers.refused(500, 'SERVER_ERROR'), { when: () => fail }), ...rules()] });
    await api(computerStatsRoute, { params: { id } });
    expect(knownVersion(id)?.programs?.ready).toBe(true);
    fail = true;
    agent = 'down';
    await beginRestart(target, 'restart', null);
    agent = 'old';
    await asks();
    expect(restartView(id)).toEqual({ at: 'notSent' });
    expect(sent).toEqual([]);
  });

  it('a look that fails during the wait does not end it: the next answer sends once', async () => {
    agent = 'down';
    await beginRestart(target, 'restart', 'feeds');
    agent = 'cut';
    await asks(2);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'waiting' });
    expect(sent).toEqual([]);
    agent = 'old';
    await asks();
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
  });

  it('reset stops the first wait and its next ask together', async () => {
    agent = 'down';
    await beginRestart(target, 'restart', null);
    const timers = vi.getTimerCount();
    resetRestarts();
    expect(vi.getTimerCount()).toBe(timers - 2);
    await later(RESTART_FIRST_MS);
    expect(looked).toBe(1);
    await beginRestart(target, 'restart', null);
    expect(sent).toEqual([]);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'waiting', elsewhere: false });
  });
  it('down for good (nobody is restarting it): after two minutes Try again is offered, and that press restarts it', async () => {
    agent = 'down';
    await beginRestart(target, 'restart', 'feeds');
    await later(RESTART_FIRST_MS - 1_000);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'waiting' });
    await later(1_100);
    expect(restartView(id)).toEqual({ at: 'notSent' });
    expect(sent).toEqual([]);
    await beginRestart(target, 'restart', 'feeds');
    expect(sent).toEqual(['restart']);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting', elsewhere: false });
  });
  it.each(['failed', 'running', 'restarting', 'no answer'] as const)('it is down and the account says "%s": only one that failed is restarted at the first press', async (status) => {
    await bootFixtureCore({ rules: [
      reply(computerReadRoute, () => (status === 'no answer' ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ data: { id, status } }))),
      ...rules(),
    ] });
    agent = 'down';
    await beginRestart(target, 'restart', null);
    if (status === 'failed') {
      expect(sent).toEqual(['restart']);
      expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting', elsewhere: false });
      return;
    }
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'waiting' });
    await later(60_000);
    expect(sent).toEqual([]);
  });
  it('it failed, and the place is left while the account is asked: nothing is sent', async () => {
    await bootFixtureCore({ rules: [reply(computerReadRoute, () => ({ ...answers.ok({ data: { id, status: 'failed' } }), delayMs: 1_000 })), ...rules()] });
    agent = 'down';
    const owner = new AbortController();
    const pressed = beginRestart(target, 'restart', null, { signal: owner.signal });
    await later(500);
    owner.abort();
    await later(2_000);
    await pressed;
    expect(sent).toEqual([]);
    expect(restartView(id)).toEqual({ at: 'idle' });
  });
  // The proxy in front of a starting agent holds a request for seconds before it says "down": the look of the press runs out of time.
  const press = async (needs: string | null = 'feeds'): Promise<void> => { const p = beginRestart(target, 'restart', needs); await later(4_100); await p; };
  it.each([['names what it waits for', 'feeds'], ['judges for itself', null]] as const)('it hangs at the press, then it is down, then new: nothing is sent, and the place that %s goes on', async (_what, needs) => {
    if (!needs) await bootFixtureCore({ rules: [current, ...rules()] });
    agent = 'down';
    held = 9_000;
    await press(needs);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'waiting', elsewhere: false });
    await later(RESTART_ASK_MS + held + 100);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'waiting' });
    agent = 'new';
    held = 0;
    await asks();
    await later(5_000);
    expect(restartView(id).at).toBe('ready');
    expect(sent).toEqual([]);
  });
  it.each([['each ask is held for 9 s and then says down', 9_000], ['no ask is ever answered', 60 * 60_000]] as const)('it hangs for good (%s): after two minutes Try again is offered, and that press restarts it', async (_what, ms) => {
    agent = 'down';
    held = ms;
    await press();
    await later(RESTART_FIRST_MS - 1_000);
    expect(restartView(id)).toMatchObject({ at: 'working' });
    await later(1_100);
    expect(restartView(id)).toEqual({ at: 'notSent' });
    expect(sent).toEqual([]);
    await press();
    expect(sent).toEqual(['restart']);
  });
  it('an old agent that is only slow: the first press waits and sends once on its answer', async () => {
    held = 5_000;
    await press();
    expect(sent).toEqual([]);
    expect(restartView(id)).toMatchObject({ doing: 'waiting' });
    await later(RESTART_ASK_MS + held + 100);
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
    agent = 'down';
    held = 0;
    await beginRestart(target, 'restart', 'feeds');
    await asks(RESTART_DOWN + 1);
    expect(restartView(id)).toMatchObject({ doing: 'starting' });
    agent = 'old';
    held = 5_000;
    await later((RESTART_OLD + 1) * (RESTART_ASK_MS + held));
    expect(restartView(id)).toEqual({ at: 'old' });
    expect(sent).toEqual(['restart']);
  });
  it('the person\'s own connection fails at the press: that is no sign of a restart, and the press goes out as before', async () => {
    agent = 'cut';
    await beginRestart(target, 'restart', 'feeds');
    expect(sent).toEqual(['restart']);
  });
  it('the API says that something else is being done with the computer: it is watched, never "nothing changed"', async () => {
    answer = () => answers.refused(409, 'COMPUTER_OPERATION_IN_PROGRESS');
    await beginRestart(target, 'restart', 'feeds');
    expect(sent).toEqual(['restart']);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'busy', elsewhere: true });
    agent = 'down';
    await asks(RESTART_DOWN);
    agent = 'new';
    await asks();
    await later(5_000);
    expect(restartView(id).at).toBe('ready');
    expect(sent).toEqual(['restart']);
  });
  it('the API says so, and it was no restart: Restart is offered again', async () => {
    answer = () => answers.refused(409, 'COMPUTER_OPERATION_IN_PROGRESS');
    await beginRestart(target, 'restart', 'feeds');
    await asks(RESTART_STEADY + 1);
    expect(restartView(id)).toEqual({ at: 'idle' });
  });
  it('the place goes away: nobody looks any more', async () => {
    const back = offerRestart(target, 'feeds');
    const second = offerRestart(target, 'feeds');
    await later(50);
    back();
    await later(RESTART_LOOK_MS + 50);
    expect(looked).toBe(2);
    second();
    await later(3 * RESTART_LOOK_MS);
    expect(looked).toBe(2);
  });
  it('a long list of old computers: a few are looked at right away, then one at a time, ten seconds apart', async () => {
    for (let i = 0; i < 30; i++) offerRestart({ ...target, container: { id: `${i}`.padStart(24, 'b'), server_name: 'sg-1' } }, 'feeds');
    await later(1_000);
    expect(looked).toBe(5);
    await later(60_000);
    expect(looked).toBeLessThanOrEqual(11);
    expect(looked).toBeGreaterThan(8);
  });
});

describe('a computer that never answers again, by the clock from the send', () => {
  it('both clocks begin at the send, after the look, even when the agent then fails', async () => {
    held = 3_000;
    const press = beginRestart(target, 'restart', null);
    expect(restartOff(id)).toBeNull();
    await vi.advanceTimersByTimeAsync(3_100);
    await press;
    expect(sent).toEqual(['restart']);
    agent = 'fails';
    held = 0;
    await vi.advanceTimersByTimeAsync(RESTART_OFF_MS - 1_000);
    expect(restartOff(id)).toBe('restart');
    expect(restartSilent(id)).toBe(false);
    await vi.advanceTimersByTimeAsync(1_500);
    expect(restartOff(id)).toBeNull();
    expect(restartSilent(id)).toBe(true);
    await vi.advanceTimersByTimeAsync(RESTART_ENDS_MS - RESTART_OFF_MS - 1_500);
    expect(restartView(id).at).toBe('working');
    await vi.advanceTimersByTimeAsync(1_500);
    expect(restartView(id).at).toBe('slow');
  });

  const never = (): Promise<FixtureAnswer> => new Promise(() => undefined);
  const cases: [string, FixtureRule[]][] = [
    ['its agent says 503 all the time', [reply(versionRoute, () => sent.length ? answers.pending5xx() : version(false))]],
    ['no ask gets an answer', [reply(versionRoute, () => sent.length ? never() : version(false))]],
    ['the restart call itself gets no answer', [reply(computerLifecycleRoute, () => { sent.push('restart'); return never(); })]],
  ];
  for (const [name, more] of cases) {
    it(`${name}: a press can go through after one minute, and after five it is slow`, async () => {
      await bootFixtureCore({ rules: [...more, ...rules()] });
      const told = vi.fn();
      const off = subscribeRestart(told);
      void beginRestart(target, 'restart', null);
      await vi.waitFor(() => expect(restartOff(id)).toBe('restart'));
      // It goes out after a checksum and the tabs' lock, in real time; one that hasn't left after two minutes is withdrawn (above).
      for (let i = 0; i < 400 && !sent.length; i++) await new Promise((r) => { realTimeout(r, 5); });
      expect(sent).toEqual(['restart']);
      await vi.advanceTimersByTimeAsync(RESTART_OFF_MS - 2_000);
      expect(restartOff(id)).toBe('restart');
      expect(restartSilent(id)).toBe(false);
      told.mockClear();
      await vi.advanceTimersByTimeAsync(2_500);
      expect(told).toHaveBeenCalled();
      expect(restartOff(id)).toBeNull();
      expect(restartSilent(id)).toBe(true);
      expect(restartView(id)).toMatchObject({ at: 'working', op: 'restart' });
      await vi.advanceTimersByTimeAsync(RESTART_ENDS_MS - RESTART_OFF_MS - 5_000);
      expect(restartView(id).at).toBe('working');
      await vi.advanceTimersByTimeAsync(5_000);
      expect(restartView(id)).toEqual({ at: 'slow' });
      expect(restartSilent(id)).toBe(true);
      off();
    });
  }

  it('"Check again" starts the five minutes afresh and turns nothing off again', async () => {
    await beginRestart(target, 'restart', null);
    agent = 'down';
    await vi.advanceTimersByTimeAsync(RESTART_ENDS_MS + 1_000);
    expect(restartView(id)).toEqual({ at: 'slow' });
    void checkRestart(target, null);
    await vi.advanceTimersByTimeAsync(RESTART_ENDS_MS - 5_000);
    expect(restartView(id).at).toBe('working');
    expect(restartOff(id)).toBeNull();
    await vi.advanceTimersByTimeAsync(6_000);
    expect(restartView(id)).toEqual({ at: 'slow' });
  });

  it('one that answers all the time is never called silent, though the answer to the restart got lost', async () => {
    answer = () => answers.pending5xx();
    await beginRestart(target, 'restart', null);
    expect(restartOff(id)).toBe('restart');
    await vi.advanceTimersByTimeAsync(RESTART_OFF_MS + 100);
    expect(restartOff(id)).toBeNull();
    expect(restartSilent(id)).toBe(false);
    await asks(RESTART_STEADY + 1);
    expect(restartView(id)).toEqual({ at: 'slow' });
    expect(restartSilent(id)).toBe(false);
    void checkRestart(target, null);
    expect(restartView(id).at).toBe('working');
    expect(restartSilent(id)).toBe(false);
    await asks();
    expect(restartSilent(id)).toBe(false);
  });

  it('one that was silent when the minute was over is not called so any more once it answers', async () => {
    answer = () => answers.pending5xx();
    await beginRestart(target, 'restart', null);
    await vi.advanceTimersByTimeAsync(RESTART_OFF_MS - 7_000);
    agent = 'down';
    // One ask without an answer around the minute: too few to prove that it was away.
    while (!restartSilent(id) && restartView(id).at === 'working' && restartOff(id)) await vi.advanceTimersByTimeAsync(500);
    expect(restartSilent(id)).toBe(true);
    agent = 'old';
    await asks(2);
    expect(restartOff(id)).toBeNull();
    expect(restartSilent(id)).toBe(false);
  });

  it('the next computer of the group is skipped with its reason after five minutes', async () => {
    await bootFixtureCore({ rules: [reply(versionRoute, () => sent.length ? never() : version(false)), ...rules()] });
    const next: Target = { project: target.project, container: { id: 'c'.repeat(24), server_name: 'sg-1' } };
    const show = vi.fn();
    const group = restartGroup([target, next], () => true, show);
    // It goes out under the tabs' lock, which takes real time: five minutes of a set clock can be over first.
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
    await vi.advanceTimersByTimeAsync(RESTART_ENDS_MS - 1_000);
    expect(restartView(id).at).toBe('working');
    await vi.advanceTimersByTimeAsync(2_000);
    await group;
    expect(show).toHaveBeenCalledWith(id, 'slow');
    expect(show).toHaveBeenCalledWith(next.container.id, 'skipped', { id, step: 'slow' });
    expect(sent).toEqual(['restart']);
  });
});

describe('what opens its programs', () => {
  it('is on again as soon as it answers after the silence', async () => {
    await beginRestart(target, 'restart', null);
    agent = 'down';
    await asks(RESTART_DOWN);
    expect(restartOff(id)).toBe('restart');
    agent = 'new';
    await asks();
    expect(restartOff(id)).toBeNull();
    expect(restartSilent(id)).toBe(false);
  });
  it('is on again after a few answers when the restart was too short to be seen', async () => {
    await beginRestart(target, 'restart', null);
    await asks(RESTART_OLD + 1);
    expect(restartView(id).at).toBe('working');
    expect(restartOff(id)).toBeNull();
    expect(restartSilent(id)).toBe(false);
  });
  describe('a restart too short to be seen by the asks', () => {
    /** The computer's own menu sends it: the start before it, the start after it, and whether the server names it to the second. */
    const short = async (o: { known: boolean; exact: boolean; later: boolean }) => {
      let at = Date.now() - 3_600_000;
      let read = 0;
      const stats = reply(computerStatsRoute, () => { read++; return answers.ok({ data: { started_at: new Date(at).toISOString(), started_at_exact: o.exact } }); });
      await bootFixtureCore({ rules: [stats, ...rules()] });
      if (o.known) await api(computerStatsRoute, { params: { id } });
      const said = watchRestart(target);
      await vi.advanceTimersByTimeAsync(5_000);
      if (o.later) at = Date.now() - 1_000;
      said(true);
      read = 0;
      await asks(2);
      await vi.advanceTimersByTimeAsync(5_000);
      return () => read;
    };
    it.each([true, false])('is over as soon as the server names a later start and the agent answers (start known before: %s)', async (known) => {
      await short({ known, exact: true, later: true });
      expect(restartView(id).at).toBe('ready');
      expect(restartOff(id)).toBeNull();
    });
    it('the start from before proves nothing', async () => {
      await short({ known: true, exact: true, later: false });
      expect(restartView(id).at).toBe('working');
    });
    it('a server that can\'t name the start for a moment after the restart is asked again', async () => {
      let exact = true;
      let at = Date.now() - 3_600_000;
      await bootFixtureCore({ rules: [reply(computerStatsRoute, () => answers.ok({ data: { started_at: new Date(at).toISOString(), started_at_exact: exact } })), ...rules()] });
      await api(computerStatsRoute, { params: { id } });
      const said = watchRestart(target);
      await vi.advanceTimersByTimeAsync(5_000);
      at = Date.now() - 1_000;
      exact = false;
      said(true);
      await asks(2);
      expect(restartView(id).at).toBe('working');
      exact = true;
      await asks(1);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(restartView(id).at).toBe('ready');
    });
    it('a server that names no exact start is asked for it once; the minute of answers counts there', async () => {
      const read = await short({ known: false, exact: false, later: true });
      expect(restartView(id).at).toBe('working');
      expect(read()).toBe(1);
      await asks(RESTART_STEADY - 2);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(restartView(id).at).toBe('ready');
    });
  });
  it('a restart from the computer\'s own menu counts from its press; one that was not done leaves nothing behind', async () => {
    const said = watchRestart(target);
    expect(restartOff(id)).toBe('restart');
    said(false);
    expect(restartView(id)).toEqual({ at: 'idle' });
    const done = watchRestart(target);
    agent = 'down';
    done(true);
    await asks(RESTART_DOWN);
    expect(restartOff(id)).toBe('restart');
    agent = 'new';
    await asks();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(restartView(id).at).toBe('ready');
    expect(sent).toEqual([]);
  });
  it('somebody else\'s restart turns nothing off here', () => {
    followRestart(target, 'restart', null);
    expect(restartView(id)).toMatchObject({ at: 'working', elsewhere: true });
    expect(restartOff(id)).toBeNull();
    expect(restartSilent(id)).toBe(false);
  });
});

describe('confirmed group restart', () => {
  // Nobody here awaits a press, and an answer needs real turns too: a real one after each second of the clock, or a look runs into its
  // time limit (LOOK_WAIT_MS) only because the clock ran ahead of it.
  const asks = async (n = 1): Promise<void> => {
    for (let ms = 0; ms < n * (RESTART_ASK_MS + 10); ms += 1_000) {
      for (let i = 0; i < 3; i++) await new Promise((done) => { realTimeout(done, 0); });
      await vi.advanceTimersByTimeAsync(1_000);
    }
  };
  const at = (digit: string, server: string): Target => ({
    project: target.project, container: { id: digit.repeat(24), server_name: server },
  });

  it('starts different servers together and stops only the queue whose first computer never returns', async () => {
    const [a, b, c, d] = [at('1', 'sg-1'), at('2', 'sg-1'), at('3', 'sg-2'), at('4', 'sg-2')] as const;
    const started: string[] = [];
    const states = new Map<string, string>();
    bootFixtureCore({ rules: [
      reply(computerLifecycleRoute, (r) => { started.push(r.path.split('/').at(-2)!); return answer(); }),
      // The first one is up at the press and never comes back from its restart.
      reply(versionRoute, (r) => r.target?.container.id === a.container.id && started.includes(a.container.id) ? answers.pending5xx() : version(true)),
      // Each of them says that a new version waits there.
      ...rules(),
    ] });
    const show = vi.fn<Parameters<typeof restartGroup>[2]>((computer, step) => { states.set(computer, step); });
    const group = restartGroup([a, b, c, d], () => true, show);
    await vi.waitFor(() => expect(started.slice().sort()).toEqual([a.container.id, c.container.id]));
    await asks(RESTART_STEADY + RESTART_DOWN);
    expect(started[2]).toBe(d.container.id);
    expect(states.get(c.container.id)).toBe('returned');
    await vi.advanceTimersByTimeAsync(RESTART_ENDS_MS);
    await group;
    expect(states.get(a.container.id)).toBe('slow');
    expect(show).toHaveBeenCalledWith(b.container.id, 'skipped', { id: a.container.id, step: 'slow' });
    expect(states.get(d.container.id)).toBe('returned');
    expect(started).not.toContain(b.container.id);
  });

  it.each([
    ['is back', false, ['looking', 'down', 'current', 'looking', 'restarting', 'returned']],
    ['does not come back', true, ['looking', 'down', 'notSent', 'skipped']],
  ] as const)('a computer that is down at the press and %s: nothing is sent to it, and it never counts as restarted', async (_, stays, expected) => {
    const [a, b] = [at('7', stays ? 'sg-8' : 'sg-7'), at('8', stays ? 'sg-8' : 'sg-7')] as const;
    const started: string[] = [];
    const steps: string[] = [];
    let down = true;
    bootFixtureCore({ rules: [
      // Up to date by now is only the one that was down.
      reply(computerStatsRoute, (r) => answers.ok({ data: { hoody_programs: { running_version: '20261224-101112', available_version: '20261228-124500', update_ready: !r.path.includes(a.container.id) } } })),
      reply(computerLifecycleRoute, (r) => { started.push(r.path.split('/').at(-2)!); return answer(); }),
      reply(versionRoute, (r) => down && r.target?.container.id === a.container.id ? answers.pending5xx() : version(true)),
    ] });
    const show = vi.fn<Parameters<typeof restartGroup>[2]>((_id, step) => { steps.push(step); });
    const group = restartGroup([a, b], () => true, show);
    await asks(RESTART_DOWN);
    expect(started).toEqual([]);
    down = stays;
    await asks(RESTART_FIRST_MS / RESTART_ASK_MS + RESTART_STEADY + RESTART_DOWN);
    await group;
    expect(steps).toEqual(expected);
    if (stays) expect(show).toHaveBeenCalledWith(b.container.id, 'skipped', { id: a.container.id, step: 'notSent' });
    else expect(show).toHaveBeenCalledWith(a.container.id, 'current');
    expect(started).toEqual(stays ? [] : [b.container.id]);
  });

  it.each(['down', 'busy'] as const)('the first computer is %s and answers again: the next one goes on', async (why) => {
    const next = at('6', 'sg-1');
    const show = vi.fn();
    if (why === 'down') agent = 'down';
    else answer = () => answers.refused(409, 'COMPUTER_OPERATION_IN_PROGRESS');
    const group = restartGroup([target, next], () => true, show);
    await vi.waitFor(() => expect(restartView(id)).toMatchObject({ at: 'working', doing: why === 'down' ? 'waiting' : 'busy', elsewhere: why === 'busy' }));
    expect(restartOff(id)).toBeNull();
    expect(sent).toEqual(why === 'down' ? [] : ['restart']);
    agent = 'old';
    answer = () => answers.ok({ status: 'success', data: {} });
    await asks(RESTART_OLD + 1);
    if (why === 'down') {
      expect(restartView(id)).toMatchObject({ doing: 'restarting' });
      expect(sent).toEqual(['restart']);
      await asks(RESTART_STEADY);
    } else expect(restartView(id).at).toBe('idle');
    expect(show.mock.calls).toEqual([
      [id, 'looking'],
      ...(why === 'down' ? [[id, 'down'], [id, 'restarting'], [id, 'returned']] : [[id, 'restarting'], [id, 'busy'], [id, 'skipped', 'unavailable']]),
      [next.container.id, 'looking'], [next.container.id, 'restarting'],
    ]);
    await asks(RESTART_STEADY + RESTART_DOWN);
    await group;
    expect(show).toHaveBeenLastCalledWith(next.container.id, 'returned');
    expect(sent).toEqual(['restart', 'restart']);
  });

  it('a hanging ask cannot hold the group past the first wait, and a retry sends even while down', async () => {
    agent = 'down';
    const show = vi.fn();
    const started = Date.now();
    const group = restartGroup([target, at('2', 'sg-1')], () => true, show);
    await vi.waitFor(() => expect(restartView(id)).toMatchObject({ at: 'working', doing: 'waiting', elsewhere: false }));
    held = 60 * 60_000;
    await vi.advanceTimersByTimeAsync(RESTART_FIRST_MS - 1_000);
    expect(restartView(id).at).toBe('working');
    expect(restartOff(id)).toBeNull();
    expect(restartSilent(id)).toBe(false);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(restartView(id).at).toBe('notSent');
    expect(show).toHaveBeenCalledWith(id, 'notSent');
    expect(show).toHaveBeenCalledWith('2'.repeat(24), 'skipped', { id, step: 'notSent' });
    await group;
    expect(Date.now() - started).toBeLessThanOrEqual(RESTART_FIRST_MS + 3_000);
    expect(sent).toEqual([]);
    held = 0;
    const retry = restartGroup([target], () => true, show);
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
    await asks(RESTART_DOWN);
    agent = 'new';
    await asks(3);
    await retry;
    expect(show).toHaveBeenCalledWith(id, 'returned');
  });

  it('a slow answer sends automatically and a concurrent retry cannot send twice', async () => {
    held = 5_000;
    const show = vi.fn();
    const group = restartGroup([target], () => true, show);
    await asks(2);
    expect(show).toHaveBeenCalledWith(id, 'down');
    expect(sent).toEqual([]);
    await asks(3);
    expect(show).toHaveBeenCalledWith(id, 'restarting');
    expect(sent).toEqual(['restart']);
    await restartGroup([target], () => true, show);
    expect(show).toHaveBeenCalledWith(id, 'skipped', 'busy');
    held = 0;
    await asks(RESTART_STEADY + RESTART_DOWN + 2);
    await group;
    expect(show).toHaveBeenCalledWith(id, 'returned');
    expect(sent).toEqual(['restart']);
  });

  it('something else goes on with a computer (409): watched, never counted as restarted', async () => {
    const steps: string[] = [];
    answer = () => answers.refused(409, 'COMPUTER_OPERATION_IN_PROGRESS');
    const show = vi.fn<Parameters<typeof restartGroup>[2]>((_id, step) => { steps.push(step); });
    const group = restartGroup([at('9', 'sg-9')], () => true, show);
    await asks(RESTART_STEADY + RESTART_DOWN);
    await group;
    expect(steps).toEqual(['looking', 'restarting', 'busy', 'skipped']);
    expect(show).toHaveBeenCalledWith('9'.repeat(24), 'skipped', 'unavailable');
  });

  it('names the refused restart and admits only one retry on its server', async () => {
    const a = at('7', 'sg-1');
    const b = at('8', 'sg-1');
    const show = vi.fn();
    answer = () => answers.refused(403, 'FORBIDDEN');
    await restartGroup([a, b], () => true, show);
    expect(show).toHaveBeenCalledWith(b.container.id, 'skipped', { id: a.container.id, step: 'refused' });
    expect(sent).toEqual(['restart']);

    const retry = restartGroup([b], () => true, show);
    await restartGroup([b], () => true, show);
    expect(show).toHaveBeenCalledWith(b.container.id, 'skipped', 'busy');
    await retry;
    expect(sent).toEqual(['restart', 'restart']);
  });

  describe('computers of one realm', () => {
    let a: Target, b: Target, c: Target;
    beforeEach(() => { [a, b, c] = [at('a', 'sg-11'), at('b', 'sg-12'), at('c', 'sg-13')]; });
    /** When each went out, by the set clock. */
    let out: [string, number][];
    let back: Map<string, number>;
    const start = (realms: Record<string, readonly string[] | undefined>, targets: readonly Target[] = [a, b], signal?: AbortSignal): { group: Promise<void>; steps: [string, string][] } => {
      out = [];
      back = new Map();
      const steps: [string, string][] = [];
      bootFixtureCore({ rules: [reply(computerLifecycleRoute, (r) => { const to = r.path.split('/').at(-2)!; out.push([to[0]!, Date.now()]); return answer(); }), ...rules()] });
      const group = restartGroup(targets, () => true, (who, step) => {
        steps.push([who[0]!, step]);
        if (step === 'returned') back.set(who[0]!, Date.now());
      }, signal, (who) => realms[who[0]!]);
      return { group, steps };
    };
    const names = () => out.map(([name]) => name);

    it.each([
      ['share one', { a: ['r1', 'r2'], b: ['r2'] }],
      ['one can\'t be read', { a: ['r1'], b: undefined }],
    ])('two servers, their realms %s: never both at once, and a minute between them', async (_what, realms) => {
      const { group, steps } = start(realms);
      await vi.waitFor(() => expect(names()).toEqual(['a']));
      await asks(RESTART_STEADY + RESTART_DOWN);
      expect(back.has('a')).toBe(true);
      await vi.waitFor(() => expect(names()).toEqual(['a', 'b']), { timeout: 5_000 }).catch(() => undefined);
      await vi.advanceTimersByTimeAsync(RESTART_REALM_MS);
      await vi.waitFor(() => expect(names()).toEqual(['a', 'b']));
      expect(out[1]![1] - back.get('a')!).toBeGreaterThanOrEqual(RESTART_REALM_MS);
      expect(steps.filter(([who]) => who === 'b')[0]).toEqual(['b', 'waiting']);
      await asks(RESTART_STEADY + RESTART_DOWN);
      await group;
      expect(back.has('b')).toBe(true);
    });

    it('two servers without a common realm go side by side', async () => {
      const { group } = start({ a: ['r1'], b: ['r2'] });
      await vi.waitFor(() => expect(names().sort()).toEqual(['a', 'b']));
      expect(back.size).toBe(0);
      await asks(RESTART_STEADY + RESTART_DOWN);
      await group;
    });

    it('one that shares a server with the first and a realm with the last joins them into one queue', async () => {
      const last = c, middle = at('b', 'sg-11'), place = new AbortController();
      const { group } = start({ a: ['r1'], b: ['r2'], c: ['r2'] }, [a, last, middle], place.signal);
      await vi.waitFor(() => expect(names()).toEqual(['a']));
      await asks(3);
      expect(names()).toEqual(['a']);
      place.abort();
      resetRestarts();
      await group;
    });

    it('closing during the minute sends nothing more', async () => {
      const place = new AbortController();
      const { group, steps } = start({ a: ['r1'], b: ['r1'] }, [a, b], place.signal);
      await vi.waitFor(() => expect(names()).toEqual(['a']));
      for (let i = 0; i < 60 && !back.has('a'); i++) await asks();
      expect(steps.at(-1)).toEqual(['b', 'waiting']);
      place.abort();
      await group;
      await vi.advanceTimersByTimeAsync(2 * RESTART_REALM_MS);
      expect(names()).toEqual(['a']);
      expect(steps.at(-1)).toEqual(['b', 'skipped']);
    });

    it('one that is refused holds back the rest of its realm; one that already restarts there does too', async () => {
      answer = () => answers.refused(403, 'FORBIDDEN');
      const { group, steps } = start({ a: ['r1'], b: ['r1'] });
      await group;
      expect(names()).toEqual(['a']);
      expect(steps.at(-1)).toEqual(['b', 'skipped']);
      resetRestarts();
      followRestart(a, 'restart', null);
      expect(restartView(a.container.id).at).toBe('working');
      const again: unknown[] = [];
      await restartGroup([b], () => true, (_who, step, why) => again.push([step, why]), undefined, () => ['r1']);
      expect(again).toEqual([['skipped', 'unavailable']]);
    });
  });

  it('sends nothing without a server or when the retry is no longer allowed', async () => {
    const show = vi.fn();
    const missing = at('9', '');
    await restartGroup([missing], () => true, show);
    await restartGroup([target], () => false, show);
    expect(show).toHaveBeenCalledWith(missing.container.id, 'skipped', 'unavailable');
    expect(show).toHaveBeenCalledWith(id, 'skipped', 'unavailable');
    expect(sent).toEqual([]);
  });

  it('closing leaves the current journey alone and sends no later restart', async () => {
    let open = true;
    const steps: string[] = [];
    const group = restartGroup([at('5', 'sg-1'), at('6', 'sg-1')], () => open, (_, step) => steps.push(step));
    await vi.waitFor(() => expect(sent).toEqual(['restart']));
    open = false;
    const reopened: string[] = [];
    await restartGroup([at('6', 'sg-1')], () => true, (_, step) => reopened.push(step));
    expect(reopened).toEqual(['skipped']);
    await asks(RESTART_STEADY + RESTART_DOWN);
    await group;
    expect(steps).toEqual(['looking', 'restarting', 'returned', 'skipped']);
    expect(sent).toEqual(['restart']);
  });
});
