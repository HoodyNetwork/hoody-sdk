// activity.backoff.test.ts: the Agent button's running count (the registry's activity read) and a computer whose agent asks
// for a password, over the real liveIO and core. After the password refusal the count is not read in the background until
// the hold ends (it was read every 15 s); Recent opened (the person asks) reads at once; the hold's end reads again.
import type * as Core from '@core';
import { boot, calls, onFetch, R1, TARGET, UID, type Reply } from '@core/test/env';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import type { Slot } from './engine';
import type { AskRecord, AskStore } from './logic';

let stored: AskRecord[] = [];
vi.mock('@core', async (orig) => ({ ...(await orig<typeof Core>()), fixtureModeActive: () => false }));
vi.mock('./data', async (orig) => ({
  ...(await orig<typeof Data>()),
  readStore: (account: string): AskStore => ({ v: 1, a: { [account]: stored.map((x) => ({ ...x })) } }),
  writeStore: () => true,
}));
const R = await import('./registry');

const MIN = 60_000;
const slot: Slot = { account: UID, project: TARGET.project.id, computer: TARGET.container.id, realm: R1, name: 'atlas', server: TARGET.container.server_name };
const rec = (k1: string, s: string): AskRecord =>
  ({ p: TARGET.project.id, c: TARGET.container.id, r: R1, s, t: null, k1, k2: k1 + '-2', rc: 'custom', n: null, at: 1, i: null, q: 0, ph: 'completed', l: '' }) as AskRecord;
const reads = () => calls.filter((c) => c.url.includes('/sessions/s1/state')).length;
// The password refusal as the computer's address sends it.
const refusal: Reply = { status: 401, body: { error: 'Authentication required.', errorCode: 'AUTH_REQUIRED' }, headers: { 'x-hoody-error-code': 'AUTH_REQUIRED' } };
let signedIn = false;

beforeEach(() => {
  boot({ realm: R1 });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  stored = [rec('a', 's1')];
  signedIn = false;
  onFetch(() => (signedIn ? { status: 200, body: { session_id: 's1', state: 'running' } } : refusal));
});
afterEach(() => { R.resetRegistryForTests(); vi.useRealTimers(); });

describe('the running count and a computer that asks for a password', () => {
  it('no background read until the hold ends; Recent reads at once; then every 15 s again', async () => {
    const src = R.activitySource(slot, TARGET);
    const off = src.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(10);
    expect(reads()).toBe(1);
    expect(src.get()).toBeNull();

    // The 15 s interval, a send or a turn ending (an automatic poke) and the tab shown again read nothing while held.
    await vi.advanceTimersByTimeAsync(4.5 * MIN);
    R.pokeActivity(slot);
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(10);
    expect(reads()).toBe(1);

    // Recent opened: the person asks, so the read goes out at once (refused again: the hold neither grows nor counts).
    R.pokeActivity(slot, true);
    await vi.advanceTimersByTimeAsync(10);
    expect(reads()).toBe(2);
    expect(src.get()).toBeNull();

    // The 5 minutes from the first refusal are up: read again; the person signed in meanwhile, so it answers.
    signedIn = true;
    await vi.advanceTimersByTimeAsync(0.5 * MIN + 1_000);
    expect(reads()).toBe(3);
    expect(src.get()?.running).toBe(1);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(reads()).toBe(4);
    off();
  });

  it('a hold another reader started (the same computer) stops this read too, and a 2xx anywhere on that computer ends it', async () => {
    const { api, defineRoute } = await import('@core');
    const version = defineRoute({ method: 'GET', path: '/version', scope: 'agent' });
    // Another reader of the same computer's agent is refused first.
    const refused = api(version, { target: TARGET }).then(() => 'answered', () => 'refused');
    await vi.advanceTimersByTimeAsync(10);
    expect(await refused).toBe('refused');
    const src = R.activitySource(slot, TARGET);
    const off = src.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(MIN);
    expect(reads()).toBe(0);
    // A person's read of that computer is answered: the hold ends and the count is read at once.
    signedIn = true;
    const answered = api(version, { target: TARGET }).then(() => 'answered', () => 'refused');
    await vi.advanceTimersByTimeAsync(10);
    expect(await answered).toBe('answered');
    expect(reads()).toBe(1);
    expect(src.get()?.running).toBe(1);
    off();
  });

  it('a wall clock set back during the hold: the hold still ends with its timer, and the count is read and shown again', async () => {
    const src = R.activitySource(slot, TARGET);
    const off = src.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(10);
    expect(reads()).toBe(1);
    vi.setSystemTime(Date.now() - 60 * MIN);
    signedIn = true;
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(reads()).toBe(2);
    expect(src.get()?.running).toBe(1);
    off();
  });

  it('Recent opened while a refused round is still out: the person\'s read goes out once that round ends', async () => {
    onFetch(() => ({ ...refusal, delayMs: 1_000 }));
    const src = R.activitySource(slot, TARGET);
    const off = src.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(10);
    expect(reads()).toBe(1);
    // The first round is still waiting for its answer when the person opens Recent.
    R.pokeActivity(slot, true);
    await vi.advanceTimersByTimeAsync(10);
    expect(reads()).toBe(1);
    // That round is refused (the computer is held now); the person's read still goes out.
    await vi.advanceTimersByTimeAsync(1_100);
    expect(reads()).toBe(2);
    off();
  });
});
