// What a place needs to show how far a restart is: since when, and that the server is done while the agent is not back yet.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { answers, api, bootFixtureCore, computerLifecycleRoute, computerStatsRoute, knownVersion, reply, versionRoute } from './index';
import { beginRestart, checkRestart, followRestart, resetRestarts, restartLeave, restartNotNeeded, restartPressedAt, restartSentAt, restartServed, restartSilent, restartView, RESTART_ASK_MS, RESTART_ENDS_MS, RESTART_OFF_MS, subscribeRestart, watchRestart } from './restart';
import type { Target } from './ctx';

let n = 0;
let id: string;
let target: Target;
let down: boolean;
let sent: number;
/** The server's own answer to the restart comes after so long. */
const SERVER_MS = 5_000;

beforeEach(async () => {
  id = String(++n).padStart(24, 'b');
  target = { project: { id: '1'.repeat(24) }, container: { id, server_name: 'sg-1' } };
  down = false;
  sent = 0;
  await bootFixtureCore({ rules: [
    reply(computerLifecycleRoute, () => { sent++; down = true; return { ...answers.ok({ status: 'success', data: {} }), delayMs: SERVER_MS }; }),
    reply(versionRoute, () => (down ? answers.pending5xx() : answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] }))),
  ] });
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => { resetRestarts(); vi.useRealTimers(); });

it('says since when, and that the server is done only after its answer, and tells the places so', async () => {
  const at = Date.now();
  void beginRestart(target, 'restart', 'feeds');
  await vi.waitFor(() => expect(sent).toBe(1));
  expect(restartPressedAt(id)! - at).toBeLessThan(1_000);
  await vi.advanceTimersByTimeAsync(SERVER_MS - 2_000);
  expect(restartView(id).at).toBe('working');
  expect(restartServed(id)).toBe(false);
  const heard: boolean[] = [];
  const off = subscribeRestart(() => heard.push(restartServed(id)));
  await vi.advanceTimersByTimeAsync(2_500);
  expect(restartServed(id)).toBe(true);
  expect(heard).toContain(true);
  off();
});

it('a press that waits for the computer counts from the press, also after it was sent', async () => {
  down = true;
  const at = Date.now();
  void beginRestart(target, 'restart', 'feeds');
  await vi.advanceTimersByTimeAsync(3 * RESTART_ASK_MS);
  expect(restartView(id)).toMatchObject({ at: 'working', doing: 'waiting' });
  expect(restartServed(id)).toBe(false);
  expect(restartSentAt(id)).toBeNull();
  down = false;
  await vi.advanceTimersByTimeAsync(2 * RESTART_ASK_MS);
  await vi.waitFor(() => expect(sent).toBe(1));
  expect(restartSentAt(id)! - at).toBeGreaterThan(2 * RESTART_ASK_MS);
  expect(restartPressedAt(id)! - at).toBeLessThan(1_000);
});

it('"Check again" keeps the time of the press and what the server said', async () => {
  const at = Date.now();
  void beginRestart(target, 'restart', 'feeds');
  await vi.waitFor(() => expect(sent).toBe(1));
  await vi.advanceTimersByTimeAsync(RESTART_ENDS_MS + 2 * RESTART_ASK_MS);
  expect(restartView(id).at).toBe('slow');
  expect(restartPressedAt(id)).toBeNull();
  // It did restart; only its programs are not back.
  expect(restartServed(id)).toBe(true);
  void checkRestart(target, 'feeds');
  expect(restartPressedAt(id)! - at).toBeLessThan(1_000);
  expect(restartServed(id)).toBe(true);
});

it.each([[null, 'idle'], ['feeds', 'notSent']] as const)('a press nothing was sent for is forgotten once no new version waits, but not one that was for something else (%s)', async (needs, then) => {
  down = true;
  void beginRestart(target, 'restart', needs, { update: true });
  await vi.advanceTimersByTimeAsync(RESTART_ENDS_MS);
  await vi.waitFor(() => expect(restartView(id).at).toBe('notSent'));
  restartNotNeeded(id);
  expect(restartView(id).at).toBe(then);
  expect(sent).toBe(0);
});

it('one that could do by then what it should was not restarted, and nobody says so', async () => {
  await bootFixtureCore({ rules: [reply(versionRoute, () => answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [{ name: 'feeds', supported: true, available: true }] }))] });
  void beginRestart(target, 'restart', 'feeds');
  await vi.waitFor(() => expect(restartView(id).at).toBe('ready'));
  expect(restartServed(id)).toBe(false);
});

it('nor after "Check again", when its answers said nothing in between', async () => {
  let asked = 0, odd = true;
  const says = (capabilities: unknown) => answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities });
  await bootFixtureCore({ rules: [reply(versionRoute, () => (asked++ > 0 && odd ? says('?') : says([{ name: 'feeds', supported: true, available: true }])))] });
  void beginRestart(target, 'restart', 'feeds');
  await vi.advanceTimersByTimeAsync(RESTART_ENDS_MS + 2 * RESTART_ASK_MS);
  expect(restartView(id).at).toBe('slow');
  odd = false;
  void checkRestart(target, 'feeds');
  await vi.waitFor(() => expect(restartView(id).at).toBe('ready'));
  expect(restartServed(id)).toBe(false);
});

it('the time of one from the computer\'s own menu runs from when it left, not from its press', async () => {
  const { leave, end } = restartLeave(new AbortController().signal);
  const done = watchRestart(target, leave);
  await vi.advanceTimersByTimeAsync(RESTART_OFF_MS + 1_000);
  expect(restartSentAt(id)).toBeNull();
  expect(restartSilent(id)).toBe(false);
  const at = Date.now();
  leave.left = true;
  expect(restartSentAt(id)! - at).toBeLessThan(1_000);
  done(true);
  expect(restartServed(id)).toBe(true);
  end();
});

it('when the server\'s answer is lost, what was known of the version before counts no longer once the computer answers again', async () => {
  await bootFixtureCore({ rules: [
    reply(computerLifecycleRoute, () => { sent++; down = true; return answers.pending5xx(); }),
    reply(versionRoute, () => (down ? answers.pending5xx() : answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] }))),
    reply(computerStatsRoute, () => answers.ok({ data: { hoody_programs: { running_version: '20261228-124500', available_version: '20261228-124500', update_ready: false } } })),
  ] });
  void beginRestart(target, 'restart', 'feeds');
  await vi.waitFor(() => expect(sent).toBe(1));
  await api(computerStatsRoute, { params: { id } });
  expect(knownVersion(id)!.at).toBeGreaterThan(0);
  await vi.advanceTimersByTimeAsync(3 * RESTART_ASK_MS);
  expect(restartServed(id)).toBe(false);
  let then: number | undefined;
  const off = subscribeRestart(() => { if (restartServed(id)) then ??= knownVersion(id)?.at ?? 0; });
  down = false;
  await vi.advanceTimersByTimeAsync(2 * RESTART_ASK_MS);
  expect(restartServed(id)).toBe(true);
  expect(then).toBe(0);
  off();
});

it('a restart sent elsewhere has no time that could be said', () => {
  followRestart(target, 'restart', 'feeds');
  expect(restartView(id).at).toBe('working');
  expect(restartPressedAt(id)).toBeNull();
  expect(restartServed(id)).toBe(false);
});
