// Somebody else's start, as the lists tell of it: it ends when they say so, it waits for a busy person without running out, and
// after an hour it is not followed again.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answers, bootFixtureCore, reply, startingPoll, versionRoute } from './index';
import { beginRestart, followRestart, resetRestarts, restartListed, restartsWaitWhile, restartView, RESTART_ASK_MS, RESTART_COUNTS_MS, RESTART_ENDS_MS, RESTART_STEADY } from './restart';
import type { Target } from './ctx';

let n = 0;
let id: string;
let target: Target;
let asked = 0;
let up = false;
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const follow = () => followRestart(target, 'start', null);
/** One following from its beginning until nobody follows any more. */
const oneRound = () => pass(RESTART_ENDS_MS + RESTART_COUNTS_MS + 5 * RESTART_ASK_MS);

beforeEach(async () => {
  id = String(++n).padStart(24, 'b');
  target = { project: { id: '1'.repeat(24) }, container: { id, server_name: 'sg-1' } };
  asked = 0;
  up = false;
  await bootFixtureCore({ rules: [reply(versionRoute, () => { asked++; return up ? answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] }) : answers.pending5xx(); })] });
  vi.useFakeTimers();
});
afterEach(() => { resetRestarts(); vi.useRealTimers(); });

describe('the lists end somebody else\'s start', () => {
  it.each(['stopped', 'paused', 'failed'] as const)('%s: over at once, also for a page that was left and opened again meanwhile', async (standing) => {
    follow();
    await pass(RESTART_ASK_MS * 2);
    expect(restartView(id).at).toBe('working');
    restartListed(id, standing);
    expect(restartView(id)).toEqual({ at: 'idle' });
  });
  it('over as well once it had taken long', async () => {
    follow();
    await pass(RESTART_ENDS_MS + RESTART_ASK_MS);
    expect(restartView(id).at).toBe('slow');
    restartListed(id, 'stopped');
    expect(restartView(id)).toEqual({ at: 'idle' });
  });
  it('"starting", "running" and no word at all end nothing', async () => {
    follow();
    for (const s of ['starting', 'running', undefined] as const) restartListed(id, s);
    expect(restartView(id).at).toBe('working');
  });
  it('a start that was pressed on this page goes on: the list is behind then', async () => {
    void beginRestart(target, 'start', null);
    restartListed(id, 'starting');
    restartListed(id, 'stopped');
    expect(restartView(id).at).toBe('working');
  });
});

describe('a busy person', () => {
  it('is asked nothing over, and its time does not run out; then it asks on and finds the computer', async () => {
    let busy = true;
    const off = restartsWaitWhile(() => busy);
    follow();
    await pass(RESTART_ENDS_MS * 3);
    expect(asked).toBe(0);
    expect(restartView(id).at).toBe('working');
    busy = false;
    up = true;
    await pass(RESTART_ASK_MS * (RESTART_STEADY + 3));
    expect(asked).toBeGreaterThan(0);
    expect(restartView(id)).toEqual({ at: 'idle' });
    off();
  });
  it('still not there when they are done: after a moment it is said to take long', async () => {
    let busy = true;
    const off = restartsWaitWhile(() => busy);
    follow();
    await pass(RESTART_ENDS_MS * 2);
    busy = false;
    await pass(RESTART_ASK_MS * (RESTART_STEADY + 15));
    expect(restartView(id).at).toBe('slow');
    off();
  });
});

describe('a start that takes more than an hour', () => {
  const anHour = async () => {
    for (let t = 0; t < startingPoll.untilMs; t += RESTART_ENDS_MS + RESTART_COUNTS_MS) { follow(); expect(restartView(id).at).toBe('working'); await oneRound(); }
  };
  it('is not followed again', async () => {
    await anHour();
    const then = asked;
    follow();
    expect(restartView(id)).toEqual({ at: 'idle' });
    await pass(RESTART_ENDS_MS);
    expect(asked).toBe(then);
  });
  it('a new start after the lists said that it is off is followed', async () => {
    await anHour();
    restartListed(id, 'stopped');
    follow();
    expect(restartView(id).at).toBe('working');
  });
});
