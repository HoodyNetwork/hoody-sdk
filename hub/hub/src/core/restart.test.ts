// A computer restarted because its programs are too old: what is sent, what counts as proof, and how it ends.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answers, bootFixtureCore, computerLifecycleRoute, computerStatsRoute, reply, versionRoute, type FixtureAnswer, type FixtureRule } from './index';
import { beginRestart, checkRestart, followRestart, offerRestart, resetRestarts, restartHeld, restartTaken, restartTaking, restartView, RESTART_ASK_MS, RESTART_ASKS, RESTART_COUNTS_MS, RESTART_DOWN, RESTART_LOOK_MS, RESTART_OLD, RESTART_STEADY, subscribeRestart } from './restart';
import { bump, type Target } from './ctx';

// Another computer in each test: core keeps a change whose answer got lost from one test to the next, and a press then rightly
// follows that one and sends nothing.
let n = 0;
let id: string;
let target: Target;

let sent: string[];
let agent: 'old' | 'new' | 'down';
let answer: () => FixtureAnswer;
/** How often the agent was asked what it can do. */
let looked: number;
const version = (feeds: boolean): FixtureAnswer => answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: feeds ? [{ name: 'feeds', supported: true, available: true }] : [] });

const rules = (): FixtureRule[] => [
  reply(computerLifecycleRoute, (r) => { sent.push(r.path.split('/').at(-1) ?? ''); return answer(); }),
  reply(versionRoute, () => { looked++; return agent === 'down' ? answers.pending5xx() : version(agent === 'new'); }),
];
const asks = async (n = 1): Promise<void> => { for (let i = 0; i < n; i++) await vi.advanceTimersByTimeAsync(RESTART_ASK_MS + 10); };

beforeEach(async () => {
  id = String(++n).padStart(24, 'a');
  target = { project: { id: '1'.repeat(24) }, container: { id, server_name: 'sg-1' } };
  sent = [];
  agent = 'old';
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

describe('a restart that brings the new version', () => {
  it('is sent once, and says restarting, starting, then ready', async () => {
    const press = beginRestart(target, 'restart', 'feeds');
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting', elsewhere: false });
    void beginRestart(target, 'restart', 'feeds');
    await press;
    agent = 'down';
    await asks(RESTART_DOWN);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'starting' });
    agent = 'new';
    await asks();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(restartView(id).at).toBe('ready');
    expect(sent).toEqual(['restart']);
  });
});

describe('a restart that changes nothing', () => {
  it('the old agent still talking right after the press proves nothing', async () => {
    await beginRestart(target, 'restart', 'feeds');
    await asks(RESTART_OLD + 1);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting' });
  });
  it('down, back and still too old: says so, and stays that way', async () => {
    await beginRestart(target, 'restart', 'feeds');
    agent = 'down';
    await asks(RESTART_DOWN);
    agent = 'old';
    await asks();
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'checking' });
    await asks(RESTART_OLD);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(restartView(id)).toEqual({ at: 'old' });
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
    await beginRestart(target, 'restart', 'feeds');
    agent = 'down';
    await asks(RESTART_ASKS + 1);
    expect(restartView(id)).toEqual({ at: 'slow' });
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
    await asks(RESTART_ASKS + 1);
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
  it('"Check again" on this page\'s own restart does not call it somebody else\'s', async () => {
    await beginRestart(target, 'restart', 'feeds');
    agent = 'down';
    await asks(RESTART_ASKS + 1);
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
    ['does not answer', 'down', 'feeds'],
    ['belongs to a place that does not say what it waits for', 'new', null],
  ] as const)('the press restarts it all the same when the agent %s', async (_why, now, needs) => {
    agent = now;
    await beginRestart(target, 'restart', needs);
    expect(sent).toEqual(['restart']);
    expect(restartView(id)).toMatchObject({ at: 'working', doing: 'restarting', elsewhere: false });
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
