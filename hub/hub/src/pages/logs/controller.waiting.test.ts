// Vitest: a logs read answered "too many reads" is sent once more after a wait. While it waits, the snapshot says so
// (`waiting`), so the page can tell that the rows shown so far (the changes) are not the whole list; it ends with the
// read, whether that brings rows or the rate-limit error.
import { describe, expect, it } from 'vitest';
import type { LogsApi } from './api';
import { WAIT_SAY_MS, createLogs, type Computer, type Logs, type Snapshot } from './controller';
import fixtures from './fixtures';
import { DEFAULT_VIEW, type Tx } from './logic';
import type { Clock } from './rules';
import { fixtureApi, type World } from './world';

const computer: Computer = { id: 'c0a7150000000000000000a1', projectId: '6a0000000000000000000001', name: 'atlas', running: true };
const t: Tx = (key) => key;
const worldOf = (state: keyof typeof fixtures.states): World => (fixtures.states[state] as { world: { data: World } }).world.data;
const store = () => { let p = {}; return { read: () => p, write: (n: object) => { p = n; return true; } }; };
function open(state: keyof typeof fixtures.states): Logs {
  const l = createLogs({ api: fixtureApi({ ...worldOf(state), delayMs: 0 }), computer, initial: DEFAULT_VIEW, prefs: store(), t, visible: () => true, online: () => true });
  l.setView(DEFAULT_VIEW);
  return l;
}
async function until(l: Logs, ok: (s: Snapshot) => boolean): Promise<Snapshot> {
  for (let i = 0; i < 600; i++) {
    const s = l.get();
    if (ok(s)) return s;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('timed out waiting for the snapshot');
}

describe('logs controller: a read told to slow down', () => {
  it('says it is waiting while the read is sent again, then shows the rate limit that stayed', async () => {
    const l = open('rate');
    const seen: boolean[] = [];
    l.subscribe(() => { seen.push(l.get().waiting); });
    const mid = await until(l, (x) => x.waiting);
    // Still loading, no error yet: the first answer was "too many reads" and the read waits its turn.
    expect(mid.loading).toBe(true);
    expect(mid.err).toBeNull();
    const end = await until(l, (x) => !!x.err);
    expect(end.err!.code).toBe('rate_limited');
    expect(end.waiting).toBe(false);
    expect(end.loading).toBe(false);
    expect(seen).toContain(true);
    l.dispose();
  });

  it('is never waiting on a read that answers', async () => {
    const l = open('quiet');
    const seen: boolean[] = [];
    l.subscribe(() => { seen.push(l.get().waiting); });
    const s = await until(l, (x) => !x.loading && x.items.length > 0);
    expect(s.waiting).toBe(false);
    expect(seen).not.toContain(true);
    l.dispose();
  });
  // A hand-moved clock for the controller and its scheduler: `tick` runs the timers that came due, oldest first.
  function handClock(): Clock & { tick(ms: number): void } {
    let t = Date.UTC(2026, 10, 11, 8, 0), n = 0;
    const due = new Map<number, { at: number; f: () => void }>();
    return {
      now: () => t,
      setTimeout: (f, ms) => { due.set(++n, { at: t + ms, f }); return n; },
      clearTimeout: (id) => { due.delete(id as number); },
      tick(ms) {
        const end = t + ms;
        for (;;) {
          const next = [...due.entries()].filter(([, x]) => x.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
          if (!next) break;
          due.delete(next[0]);
          t = Math.max(t, next[1].at);
          next[1].f();
        }
        t = end;
      },
    };
  }
  const settle = () => new Promise((r) => setTimeout(r, 30));
  /** The fixture reads, with the logs kit's answers decided per read: `list` and `stats` get the read's number (from 1)
   *  and answer what the fixture would, a refusal, or later (a promise to wait for). */
  function apiOf(state: keyof typeof fixtures.states, o: { list?: (n: number) => unknown; stats?: (n: number) => unknown; changes?: Promise<void> }): LogsApi {
    const base = fixtureApi({ ...worldOf(state), delayMs: 0 });
    const n = { list: 0, stats: 0 };
    return {
      ...base,
      kit: (k, path, opts) => {
        if (k !== 'logs') return base.kit(k, path, opts);
        const which = String(path).startsWith('/_logs/stats') ? 'stats' : 'list';
        const fault = o[which]?.(++n[which]);
        // A promise holds the read until it settles; any other value is the refusal it answers.
        if (fault instanceof Promise) return fault.then(() => base.kit(k, path, opts));
        return fault ? Promise.reject(fault) : base.kit(k, path, opts);
      },
      side: (scope, path, opts) => (o.changes ? o.changes.then(() => base.side(scope, path, opts)) : base.side(scope, path, opts)),
    };
  }
  const start = (api: LogsApi, clock?: Clock): { l: Logs; seen: boolean[] } => {
    const l = createLogs({ api, computer, initial: DEFAULT_VIEW, prefs: store(), t, visible: () => true, online: () => true, ...(clock ? { clock } : {}) });
    const seen: boolean[] = [];
    l.subscribe(() => { seen.push(l.get().waiting); });
    l.setView(DEFAULT_VIEW);
    return { l, seen };
  };

  describe('a computer that has just been started', () => {
    const gone = { status: 502, code: 'BAD_GATEWAY' };
    const open = (api: LogsApi, clock: Clock, starting: boolean): Logs => {
      const l = createLogs({ api, computer, initial: DEFAULT_VIEW, prefs: store(), t, visible: () => true, online: () => true, clock, starting: () => starting });
      l.setView(DEFAULT_VIEW);
      return l;
    };

    it('reads again by itself and says that it is still starting, never that it failed', async () => {
      const clock = handClock();
      const l = open(apiOf('many', { list: (n) => (n === 1 ? gone : null) }), clock, true);
      const mid = await until(l, (x) => !!x.starting);
      expect(mid).toMatchObject({ loading: true, err: null, chgFailed: false });
      clock.tick(1_500);
      const end = await until(l, (x) => !x.loading);
      expect(end).toMatchObject({ starting: false, err: null, chgFailed: false });
      expect(end.items.length).toBeGreaterThan(0);
      l.dispose();
    });

    it('says the failure when it lasts', async () => {
      const clock = handClock();
      const l = open(apiOf('many', { list: () => gone, stats: () => gone }), clock, true);
      for (const ms of [1_500, 3_000, 6_000, 10_000]) {
        await until(l, (x) => !!x.starting);
        expect(l.get().err).toBeNull();
        clock.tick(ms);
        await settle();
      }
      const end = await until(l, (x) => !!x.err);
      expect(end).toMatchObject({ loading: false, starting: false });
      l.dispose();
    });

    it('a computer that has been running says it at once', async () => {
      const l = open(apiOf('many', { list: () => gone }), handClock(), false);
      const end = await until(l, (x) => !!x.err);
      expect(end.starting).toBe(false);
      l.dispose();
    });
  });

  it('the counts told to slow down while the list answers: never waiting', async () => {
    const clock = handClock();
    const { l, seen } = start(apiOf('many', { stats: () => ({ status: 429, retryAfterMs: 5_000 }) }), clock);
    const s = await until(l, (x) => !x.loading && x.items.length > 0);
    expect(s.waiting).toBe(false);
    clock.tick(WAIT_SAY_MS + 5_000);
    await settle();
    expect(seen).not.toContain(true);
    expect(l.get().waitUntil).toBeNull();
    l.dispose();
  });

  it('the list answers on its second try while the changes are slow: the wait ends with the list, not with the changes', async () => {
    const clock = handClock();
    let changes!: () => void;
    const held = new Promise<void>((r) => { changes = r; });
    const { l } = start(apiOf('many', { list: (n) => (n === 1 ? { status: 429, retryAfterMs: 3_000 } : null), changes: held }), clock);
    await until(l, (x) => x.waiting);
    clock.tick(3_000);
    // The list rows are in; the changes have not answered, so the page is still loading, but nothing is held back.
    const s = await until(l, (x) => x.items.length > 0);
    expect(s.loading).toBe(true);
    expect(s.waiting).toBe(false);
    clock.tick(WAIT_SAY_MS);
    await settle();
    expect(l.get().waitUntil).toBeNull();
    changes();
    await until(l, (x) => !x.loading);
    l.dispose();
  });

  it('a long wait: "still reading" for ten seconds, then the time of the next try, then the read is sent again', async () => {
    const clock = handClock();
    const t0 = clock.now();
    const { l } = start(apiOf('many', { list: (n) => (n === 1 ? { status: 429, retryAfterMs: 60_000 } : null) }), clock);
    const mid = await until(l, (x) => x.waiting);
    expect(mid.waitUntil).toBeNull();
    clock.tick(WAIT_SAY_MS - 1);
    await settle();
    expect(l.get().waiting).toBe(true);
    clock.tick(1);
    const long = await until(l, (x) => x.waitUntil !== null);
    expect(long.waiting).toBe(false);
    expect(long.loading).toBe(true);
    expect(long.waitUntil).toBe(t0 + 60_000);
    clock.tick(60_000);
    const end = await until(l, (x) => !x.loading);
    expect(end.waitUntil).toBeNull();
    expect(end.waiting).toBe(false);
    expect(end.err).toBeNull();
    expect(end.items.length).toBeGreaterThan(0);
    l.dispose();
  });

  it('a long wait whose next try is slow to answer: once the try has gone out, no time in the past is named as the next try', async () => {
    const clock = handClock();
    let release!: () => void;
    const hold = new Promise<void>((r) => { release = r; });
    const { l } = start(apiOf('many', { list: (n) => (n === 1 ? { status: 429, retryAfterMs: 60_000 } : hold) }), clock);
    await until(l, (x) => x.waiting);
    clock.tick(WAIT_SAY_MS);
    const named = await until(l, (x) => x.waitUntil !== null);
    const at = named.waitUntil!;
    clock.tick(at - clock.now());
    await settle();
    clock.tick(30_000);
    await settle();
    // 30 s past the named time, the try is out and has not answered: plain loading, no band.
    const s = l.get();
    expect(s.loading).toBe(true);
    expect(s.waitUntil).toBeNull();
    expect(s.waiting).toBe(false);
    release();
    const end = await until(l, (x) => !x.loading);
    expect(end.err).toBeNull();
    expect(end.items.length).toBeGreaterThan(0);
    l.dispose();
  });
});
