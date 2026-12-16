// Vitest: live Apps over a scripted run-open machine. What a result means for the row (unknown is never
// "didn't start"), what the recent list keeps (handles and names, never a code), and that a Restart starts
// nothing while the old copy may still run.
import type { RunHandle, RunOpen, RunResult, Target } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rowView, unresolved, type Item, type OpenApp } from '../logic';
import { closePatch, itemFor, liveCheck, liveForget, liveOpen, liveRestart, liveStop, openPatch, openRequest, relistStored, statusPatch, switchScopeForTests, type LiveCtx } from './live';
import { admitLaunch, releaseLaunch, resetAdmitForTests, RESERVE_TTL_MS } from './admit';
import { merge, ops } from './ops';
import { addRecent, fromHandle, loadRecent, openRoomLeft, readRecent, recentKey, saveRecent, settleRecent, toHandle } from './recent';

const P = 'a'.repeat(24);
const C = 'b'.repeat(24);
const TARGET: Target = { project: { id: P }, container: { id: C } };
const HANDLE: RunHandle = { v: 1, terminal_id: 15001, incarnation: 'c'.repeat(32), command_id: 7, display: 15001, launch_tag: 'd'.repeat(16), opens_in: 'web', web: { port: 18888, path: '/lab' }, computer: { project: P, computer_id: C } };

const starter: Item = {
  type: 'starter', name: 'JupyterLab', id: 'jupyterlab', description: '', opensIn: 'web', by: 'server', provider: null, version: '', attr: '', path: '', sourceId: '', setId: '', app: 'jupyterlab',
  shares: false, runnable: true, unsure: false, installed: false, also: [], ready: true, tier: 0, ord: 0, group: 0, detail: '',
};
const searchRow: Item = { ...starter, type: 'row', name: 'htop', id: 'cand1', opensIn: 'terminal', provider: 'nix', setId: 'set1', app: 'htop' };

const ok = (r: Partial<RunResult>): RunResult => ({ ok: true, code: 'ok', message: '', ...r });

/** A machine whose every call answers from a script; calls are recorded. */
function machine(s: Partial<Record<'open' | 'status' | 'close' | 'watch', () => RunResult>>) {
  const calls: string[] = [];
  const m = {
    capabilities: async () => ok({}),
    catalog: async () => ok({}),
    find: async () => ok({}),
    open: async () => (calls.push('open'), s.open ? s.open() : ok({ state: 'starting', handle: HANDLE })),
    status: async () => (calls.push('status'), s.status ? s.status() : ok({ state: 'running' })),
    close: async () => (calls.push('close'), s.close ? s.close() : ok({ state: 'stopped', code: 'stopped' })),
    watch: async () => (calls.push('watch'), s.watch ? s.watch() : ok({ state: 'ready', code: 'ready' })),
  } as unknown as RunOpen;
  return { m, calls };
}

function row(key: string): OpenApp {
  return { key, name: 'JupyterLab', catalogId: 'jupyterlab', app: 'jupyterlab', opensIn: 'web', state: 'starting', terminal: null, handle: '', source: '', command: '', settings: [], urls: {}, startedAt: 0, computer: C };
}
const patched = (key: string) => ({ ...ops.get().launches.find((l) => l.key === key), ...ops.get().patches.get(key) });
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  ops.reset();
  saveRecent(readRecent(null));
  resetAdmitForTests();
});
/** Waits until the Open is out (it is admitted first, under the cross-tab lock). */
async function sentOpen(out: () => boolean) {
  for (let i = 0; i < 50 && !out(); i++) await tick();
  expect(out()).toBe(true);
}
/** The live reservations of every tab, read without writing one (a room of 0 admits nothing). */
async function reservedNow(): Promise<readonly string[]> {
  let seen: readonly string[] = [];
  await admitLaunch('probe|p', (o) => ((seen = o), 0));
  return seen;
}

describe('what a result means for the row', () => {
  it('an Open without a state that may have been sent is unknown (start unconfirmed), never "didn\'t start"', () => {
    expect(openPatch(ok({ ok: false, code: 'couldnt_start' }))).toEqual({ state: 'unknown', code: 'start_unconfirmed' });
    expect(openPatch(ok({ ok: false, code: 'busy', notSent: true }))).toEqual({ state: 'not_started', code: 'busy' });
    expect(openPatch(ok({ state: 'running', code: 'running' }))).toEqual({ state: 'running', code: '' });
    expect(openPatch(ok({ state: 'exited', code: 'exited_error', exit_code: 2 }))).toEqual({ state: 'exited', code: '', exitCode: 2 });
  });

  it('a Stop that was never sent changes nothing; one without a state is unconfirmed', () => {
    expect(closePatch(ok({ ok: false, code: 'unreachable', notSent: true }))).toBeNull();
    expect(closePatch(ok({ ok: false, code: 'unreachable' }))).toEqual({ state: 'unknown', code: 'stop_unconfirmed' });
    expect(closePatch(ok({ state: 'stopped', code: 'terminal_replaced' }))).toEqual({ state: 'stopped', code: 'terminal_replaced' });
  });

  it('a read with no answer leaves a known row alone, unless Check asked', () => {
    const noAnswer = ok({ ok: false, state: 'unknown', code: 'unreachable', transient: true });
    const running = { ...row('k'), state: 'running' as const };
    expect(statusPatch(noAnswer, running, false)).toBeNull();
    expect(statusPatch(noAnswer, running, true)).toEqual({ state: 'unknown', code: 'unreachable' });
    expect(statusPatch(noAnswer, { ...row('k'), state: 'unknown', code: 'checking' }, false)).toEqual({ state: 'unknown', code: 'unreachable' });
  });
});

describe('the open request', () => {
  it('a starter opens only as that starter; a search row as its candidate, in a window or terminal', () => {
    expect(openRequest(starter, { args: ['--x'] })).toEqual({ app: 'jupyterlab', catalog: true, args: ['--x'] });
    expect(openRequest(searchRow, {})).toEqual({ app: 'htop', pick: { candidate_id: 'cand1', set_id: 'set1' }, opensIn: 'terminal', selector: { source: ['nix'] } });
    expect(openRequest({ ...searchRow, opensIn: 'screen' }, {}).opensIn).toBe('window');
    expect(openRequest({ ...searchRow, opensIn: 'web' }, {})).not.toHaveProperty('opensIn');
    expect(openRequest(searchRow, {}, true)).toEqual({ app: 'htop', opensIn: 'terminal' }); // a reopen keeps its row's mode
  });
});

describe('live Open, Stop, Check, Restart', () => {
  it('an admitted launch joins the recent list (handle and names only); its access code stays in memory', async () => {
    const access = { name: 'JUPYTER_TOKEN', value: 'secret-code-123' };
    const { m } = machine({ open: () => ok({ state: 'starting', handle: HANDLE, access }) });
    ops.addLaunch(row('k1'));
    const env = { JUPYTER_PORT: 'v' };
    await liveOpen({ m, target: TARGET }, 'k1', starter, { env });
    expect(access.value).toBe('');
    expect(ops.get().patches.get('k1')?.accessCode).toBe('secret-code-123');
    const stored = loadRecent().rows;
    expect(stored).toHaveLength(1);
    expect(JSON.stringify(loadRecent())).not.toContain('secret-code-123');
    expect(stored[0]).toMatchObject({ name: 'JupyterLab', catalog_id: 'jupyterlab', terminal_id: 15001, asks_code: true, opens_in: 'web' });
    expect(ops.get().runs.get('k1')).toEqual(stored[0]);
    expect(patched('k1')).toMatchObject({ terminal: 15001, handle: 'd'.repeat(16), opensIn: 'web' });
    expect(env.JUPYTER_PORT).toBe('v');
  });

  it('no machine (no computer yet): nothing is sent and the row says it didn\'t start', async () => {
    ops.addLaunch(row('k2'));
    await liveOpen({ m: null, target: null }, 'k2', starter, {});
    expect(patched('k2')).toMatchObject({ state: 'not_started', code: 'unreachable' });
    expect(loadRecent().rows).toHaveLength(0);
  });

  it('an account switch while an Open runs: its answer writes nothing (no row, no recent entry)', async () => {
    let release: ((r: RunResult) => void) | null = null;
    const m = { open: () => new Promise<RunResult>((r) => (release = r)) } as unknown as RunOpen;
    ops.addLaunch(row('k3'));
    const p = liveOpen({ m, target: TARGET }, 'k3', starter, {});
    await sentOpen(() => release !== null);
    ops.reset();
    release!(ok({ state: 'starting', handle: HANDLE, access: { name: 'JUPYTER_TOKEN', value: 'gone' } }));
    await p;
    expect(ops.get().launches).toHaveLength(0);
    expect(ops.get().patches.size).toBe(0);
    expect(loadRecent().rows).toHaveLength(0);
  });

  it('an account switch while the Open waits for its place sends nothing', async () => {
    const { m, calls } = machine({});
    ops.addLaunch(row('k3b'));
    const p = liveOpen({ m, target: TARGET }, 'k3b', starter, {});
    ops.reset();
    expect(await p).toBeNull();
    expect(calls).toEqual([]);
    expect(loadRecent().rows).toHaveLength(0);
    expect(await reservedNow()).toEqual([]);
  });

  it('a Restart whose stop is unconfirmed starts nothing', async () => {
    const { m, calls } = machine({ close: () => ok({ ok: false, code: 'unreachable' }) });
    const c: LiveCtx = { m, target: TARGET };
    ops.addLaunch(row('k4'));
    ops.bind('k4', fromHandle(HANDLE, { name: 'JupyterLab' }, 1)!);
    let relaunched = 0;
    expect(await liveRestart(c, 'k4', () => relaunched++)).toBe('unconfirmed');
    expect(relaunched).toBe(0);
    expect(calls).toEqual(['close']);
    expect(patched('k4')).toMatchObject({ state: 'unknown', code: 'stop_unconfirmed' });
  });

  it('a Restart whose stop was not sent, or answered still running, failed (not unconfirmed)', async () => {
    for (const [k, res] of [['k6', { ok: false, code: 'unreachable', notSent: true }], ['k7', { ok: false, code: 'still_running', state: 'running' }]] as const) {
      const { m } = machine({ close: () => ok(res) });
      ops.addLaunch(row(k));
      ops.bind(k, fromHandle(HANDLE, { name: 'JupyterLab' }, 1)!);
      let relaunched = 0;
      expect(await liveRestart({ m, target: TARGET }, k, () => relaunched++)).toBe('failed');
      expect(relaunched).toBe(0);
    }
    ops.addLaunch(row('k8'));
    expect(await liveRestart({ m: null, target: TARGET }, 'k8', () => {})).toBe('failed');
  });

  it('a Restart whose stop ended the copy forgets the old row and starts once', async () => {
    const { m } = machine({});
    const stored = fromHandle(HANDLE, { name: 'JupyterLab' }, 1)!;
    saveRecent(addRecent(loadRecent(), stored));
    ops.addLaunch(row('k5'));
    ops.bind('k5', stored);
    let relaunched = 0;
    expect(await liveRestart({ m, target: TARGET }, 'k5', () => relaunched++)).toBe('done');
    expect(relaunched).toBe(1);
    expect(ops.get().forgotten.has('k5')).toBe(true);
    expect(loadRecent().rows).toHaveLength(0);
  });

  it('Check reads once; a read made stale by a later one writes nothing', async () => {
    const answers = [ok({ state: 'exited', exit_code: 0 }), ok({ state: 'running' })];
    let n = 0;
    const m = {
      status: () => {
        const i = n++;
        return new Promise<RunResult>((r) => setTimeout(() => r(answers[i]!), i === 0 ? 20 : 0));
      },
    } as unknown as RunOpen;
    ops.addLaunch(row('k6'));
    ops.bind('k6', fromHandle(HANDLE, { name: 'JupyterLab' }, 1)!);
    const first = liveCheck({ m, target: TARGET }, 'k6');
    await tick();
    await liveCheck({ m, target: TARGET }, 'k6');
    await first;
    expect(patched('k6').state).toBe('running');
  });

  it('Forget takes the row off both lists; Undo brings it back', () => {
    const stored = fromHandle(HANDLE, { name: 'JupyterLab' }, 1)!;
    saveRecent(addRecent(loadRecent(), stored));
    ops.addLaunch(row('k7'));
    ops.bind('k7', stored);
    const undo = liveForget('k7');
    expect(loadRecent().rows).toHaveLength(0);
    undo();
    expect(loadRecent().rows.map(recentKey)).toEqual([recentKey(stored)]);
    expect(ops.get().forgotten.has('k7')).toBe(false);
  });
});

describe('the recent list', () => {
  it('reads a stored document and drops rows that do not check', () => {
    const good = { name: 'htop', opens_in: 'terminal', computer: { project: P, computer_id: C }, terminal_id: 15002, incarnation: 'e'.repeat(32), command_id: 1, launch_tag: 'f'.repeat(16), display: 15002, started_at: 5 };
    const d = readRecent({ v: 2, rows: [good, { ...good, terminal_id: 80 }, { ...good, display: 15003 }, { ...good, name: '' }, good], ack: ['miniserve', 'nope'] });
    expect(d.rows).toHaveLength(1);
    expect(d.ack).toEqual(['miniserve']);
    expect(readRecent({ v: 1, rows: [good] }).rows).toHaveLength(0);
    expect(toHandle(d.rows[0]!)).toMatchObject({ terminal_id: 15002, opens_in: 'terminal', computer: { project: P, computer_id: C } });
  });

  const hOf = (i: number): RunHandle => ({ ...HANDLE, terminal_id: 15002 + i, display: 15002 + i, command_id: 100 + i, launch_tag: i.toString(16).padStart(16, '0') });
  const nth = (i: number) => fromHandle(hOf(i), { name: `app${i}`, app: `app${i}` }, 10 + i)!;

  it('a launch no read settled outlives 20 newer settled launches; after a reload it is listed and still holds an Open', async () => {
    const unsure = fromHandle(HANDLE, { name: 'JupyterLab', catalogId: 'jupyterlab', app: 'jupyterlab' }, 1)!;
    let d = addRecent(readRecent(null), unsure);
    for (let i = 1; i <= 20; i++) {
      const r = nth(i);
      d = settleRecent(addRecent(d, r), recentKey(r), r.launch_tag, true);
    }
    saveRecent(d);
    expect(loadRecent().rows.map(recentKey)).toContain(recentKey(unsure));
    // A reload: the list is read back into rows; the unsettled launch lists unread and holds a second Open.
    ops.reset();
    const { m } = machine({ status: () => ok({ ok: false, state: 'unknown', code: 'unreachable', transient: true }) });
    relistStored({ m, target: TARGET });
    const rows = merge(undefined, ops.get());
    const mine = rows.find((r) => r.terminal === 15001);
    expect(mine).toBeTruthy();
    expect(unresolved(rows, { catalogId: 'jupyterlab', app: 'jupyterlab' }).map((r) => r.key)).toEqual([mine!.key]);
  });

  it('a settled launch is capped as history; unsettled ones count apart, up to their own bound', () => {
    let d = readRecent(null);
    for (let i = 1; i <= 25; i++) {
      const r = nth(i);
      d = settleRecent(addRecent(d, r), recentKey(r), r.launch_tag, true);
    }
    expect(d.rows).toHaveLength(20);
    for (let i = 26; i <= 57; i++) d = addRecent(d, nth(i));
    expect(d.rows.filter((r) => r.settled)).toHaveLength(20);
    expect(d.rows.filter((r) => !r.settled)).toHaveLength(32);
    // Over their own bound, unsettled launches take the oldest settled rows' room, never each other's.
    for (let i = 58; i <= 70; i++) d = addRecent(d, nth(i));
    expect(d.rows.filter((r) => !r.settled)).toHaveLength(45);
    expect(d.rows.filter((r) => r.settled).map(recentKey)).toEqual([25, 24, 23, 22, 21, 20, 19].map((i) => recentKey(nth(i))));
    // A value that is not true is not settled (fails closed: kept as a launch that may hold an Open).
    expect(readRecent({ v: 2, rows: [{ ...nth(1), settled: 'yes' }], ack: [] }).rows[0]).not.toHaveProperty('settled');
  });

  it('with 32 launches not settled, a new Open is refused unsent and every one of them is still listed after a reload', async () => {
    let d = readRecent(null);
    for (let i = 1; i <= 32; i++) d = addRecent(d, nth(i));
    saveRecent(d);
    const before = loadRecent().rows.map(recentKey);
    expect(before).toHaveLength(32);
    const { m, calls } = machine({});
    ops.addLaunch(row('k9'));
    expect(await liveOpen({ m, target: TARGET }, 'k9', starter, {})).toBeNull();
    expect(calls).toEqual([]);
    expect(patched('k9')).toMatchObject({ state: 'not_started', code: 'open_full' });
    // A reload: all 32 are read back, each still holding its app's Open.
    ops.reset();
    relistStored({ m: machine({ status: () => ok({ ok: false, state: 'unknown', code: 'unreachable', transient: true }) }).m, target: TARGET });
    expect(loadRecent().rows.map(recentKey)).toEqual(before);
    const rows = merge(undefined, ops.get());
    for (const i of [1, 32]) expect(unresolved(rows, { catalogId: `app${i}`, app: `app${i}` }).length).toBeGreaterThan(0);
  });

  it('one place short of the bound, an Open is sent and stored beside the 31', async () => {
    let d = readRecent(null);
    for (let i = 1; i <= 31; i++) d = addRecent(d, nth(i));
    saveRecent(d);
    const { m, calls } = machine({});
    ops.addLaunch(row('k10'));
    await liveOpen({ m, target: TARGET }, 'k10', starter, {});
    expect(calls[0]).toBe('open');
    // Stored beside the 31, every one of which is kept.
    const keys = loadRecent().rows.map(recentKey);
    expect(keys).toHaveLength(32);
    for (let i = 1; i <= 31; i++) expect(keys).toContain(recentKey(nth(i)));
  });

  it('a launch stored over the bound (another tab admitted it at 31) keeps every older unsettled launch across a reload', () => {
    let d = readRecent(null);
    for (let i = 1; i <= 32; i++) d = addRecent(d, nth(i));
    saveRecent(d);
    saveRecent(addRecent(loadRecent(), nth(33)));
    const keys = loadRecent().rows.map(recentKey);
    for (let i = 1; i <= 33; i++) expect(keys).toContain(recentKey(nth(i)));
  });

  it('a lost Stop that puts a settled launch back among 32 unsettled ones drops none of them across a reload', () => {
    let d = readRecent(null);
    const was = nth(40);
    d = settleRecent(addRecent(d, was), recentKey(was), was.launch_tag, true);
    for (let i = 1; i <= 32; i++) d = addRecent(d, nth(i));
    saveRecent(settleRecent(d, recentKey(was), was.launch_tag, false));
    const rows = loadRecent().rows;
    expect(rows.filter((r) => !r.settled)).toHaveLength(33);
    for (const i of [1, 32, 40]) expect(rows.map(recentKey)).toContain(recentKey(nth(i)));
  });

  it('an Open whose progress stored its row but whose answer is out counts once: the last place is still given', async () => {
    let d = readRecent(null);
    for (let i = 1; i <= 30; i++) d = addRecent(d, nth(i));
    saveRecent(d);
    let answer!: () => void;
    const held = new Promise<void>((r) => (answer = r));
    const base = machine({}).m;
    const slow = { ...base, open: async (_req: unknown, o: { onProgress?: (e: unknown) => void }) => {
      o.onProgress?.({ handle: hOf(31), state: 'starting' });
      await held;
      return ok({ state: 'running', handle: hOf(31) });
    } } as unknown as RunOpen;
    ops.addLaunch(row('k31'));
    const first = liveOpen({ m: slow, target: TARGET }, 'k31', starter, {});
    await tick();
    expect(loadRecent().rows.map(recentKey)).toContain(recentKey(nth(31)));
    const { m, calls } = machine({ open: () => ok({ state: 'starting', handle: hOf(32) }) });
    ops.addLaunch(row('k32'));
    await liveOpen({ m, target: TARGET }, 'k32', { ...starter, id: 'other', app: 'other', name: 'Other' }, {});
    expect(calls[0]).toBe('open');
    expect(patched('k32').code).not.toBe('open_full');
    answer();
    await first;
    const keys = loadRecent().rows.map(recentKey);
    for (const i of [1, 30, 31, 32]) expect(keys).toContain(recentKey(nth(i)));
  });

  it('an Open another tab has out (reserved, no row stored yet) takes the last place: this tab sends nothing until it ends', async () => {
    let d = readRecent(null);
    for (let i = 1; i <= 31; i++) d = addRecent(d, nth(i));
    saveRecent(d);
    expect(await admitLaunch('tab2|k1', (o) => openRoomLeft(loadRecent(), o.length))).toBe('admitted');
    const { m, calls } = machine({});
    ops.addLaunch(row('k11'));
    expect(await liveOpen({ m, target: TARGET }, 'k11', starter, {})).toBeNull();
    expect(calls).toEqual([]);
    expect(patched('k11')).toMatchObject({ state: 'not_started', code: 'open_full' });
    // The other tab's Open ended: its place is free again.
    await releaseLaunch('tab2|k1');
    ops.addLaunch(row('k12'));
    await liveOpen({ m, target: TARGET }, 'k12', starter, {});
    expect(calls[0]).toBe('open');
  });

  it('two Opens of this tab waiting for the last place: the one pressed first gets it', async () => {
    // A lock manager like the browser's: one holder at a time, the next request granted in a later task.
    let tail: Promise<unknown> = Promise.resolve();
    const locks = { request: (_n: string, _o: unknown, fn: () => unknown) => {
      const run = tail.then(() => new Promise((r) => setTimeout(r, 0))).then(fn);
      tail = run.then(() => undefined, () => undefined);
      return run;
    } };
    vi.stubGlobal('navigator', { ...globalThis.navigator, locks });
    try {
      let d = readRecent(null);
      for (let i = 1; i <= 31; i++) d = addRecent(d, nth(i));
      saveRecent(d);
      let answer!: () => void;
      const out = new Promise<void>((r) => (answer = r));
      const first = machine({});
      const slow = { ...first.m, open: async () => { first.calls.push('open'); await out; return ok({ state: 'starting', handle: hOf(32) }); } } as unknown as RunOpen;
      const second = machine({ open: () => ok({ state: 'starting', handle: hOf(33) }) });
      ops.addLaunch(row('k1'));
      ops.addLaunch(row('k2'));
      // Both pressed before either has its place: the later one waiting does not take the earlier one's.
      const p1 = liveOpen({ m: slow, target: TARGET }, 'k1', starter, {});
      const p2 = liveOpen({ m: second.m, target: TARGET }, 'k2', { ...starter, id: 'other', app: 'other', name: 'Other' }, {});
      expect(await p2).toBeNull();
      expect(first.calls).toContain('open');
      expect(patched('k1').code).not.toBe('open_full');
      expect(second.calls).toEqual([]);
      expect(patched('k2')).toMatchObject({ state: 'not_started', code: 'open_full' });
      answer();
      await p1;
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("an Open of another account still out takes none of this account's places", async () => {
    switchScopeForTests('acctA|r');
    try {
      let d = readRecent(null);
      for (let i = 1; i <= 31; i++) d = addRecent(d, nth(i));
      let answer!: () => void;
      const out = new Promise<void>((r) => (answer = r));
      const a = machine({});
      const slowA = { ...a.m, open: async () => { a.calls.push('open'); await out; return ok({ state: 'starting', handle: hOf(40) }); } } as unknown as RunOpen;
      ops.addLaunch(row('kA'));
      const pA = liveOpen({ m: slowA, target: TARGET }, 'kA', starter, {});
      await sentOpen(() => a.calls.includes('open'));
      // The person switches to account B, whose list holds 31 launches: one place is left for B.
      switchScopeForTests('acctB|r');
      saveRecent(d);
      const b = machine({ open: () => ok({ state: 'starting', handle: hOf(41) }) });
      ops.addLaunch(row('kB'));
      await liveOpen({ m: b.m, target: TARGET }, 'kB', { ...starter, id: 'other', app: 'other', name: 'Other' }, {});
      expect(b.calls[0]).toBe('open');
      expect(patched('kB').code).not.toBe('open_full');
      answer();
      await pA;
    } finally {
      switchScopeForTests('');
    }
  });

  it('two tabs at the last place at once: exactly one Open is admitted', async () => {
    let d = readRecent(null);
    for (let i = 1; i <= 31; i++) d = addRecent(d, nth(i));
    saveRecent(d);
    const room = (o: readonly string[]) => openRoomLeft(loadRecent(), o.length);
    const got = await Promise.all([admitLaunch('tabA|k1', room), admitLaunch('tabB|k1', room)]);
    expect([...got].sort()).toEqual(['admitted', 'full']);
    expect(await reservedNow()).toHaveLength(1);
  });

  it('a reservation of a tab that went away expires and frees its place', async () => {
    let d = readRecent(null);
    for (let i = 1; i <= 31; i++) d = addRecent(d, nth(i));
    saveRecent(d);
    await admitLaunch('gone|k1', () => 1);
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + RESERVE_TTL_MS + 1);
    try {
      const { m, calls } = machine({});
      ops.addLaunch(row('k13'));
      await liveOpen({ m, target: TARGET }, 'k13', starter, {});
      expect(calls[0]).toBe('open');
    } finally {
      clock.mockRestore();
    }
  });

  it('an Open that ended leaves no reservation behind', async () => {
    const { m } = machine({});
    ops.addLaunch(row('k14'));
    await liveOpen({ m, target: TARGET }, 'k14', starter, {});
    await tick();
    expect(await reservedNow()).toEqual([]);
  });

  it('a read that settles a launch marks its stored row in place; one that leaves it unknown again unmarks it', async () => {
    const stored = fromHandle(HANDLE, { name: 'JupyterLab' }, 1)!;
    const newer = nth(1);
    saveRecent(addRecent(addRecent(loadRecent(), stored), newer));
    ops.addLaunch(row('k8'));
    ops.bind('k8', stored);
    const ctx = (r: RunResult) => ({ m: machine({ status: () => r, close: () => r }).m, target: TARGET });
    await liveCheck(ctx(ok({ state: 'running' })), 'k8');
    expect(loadRecent().rows.map((r) => [recentKey(r), !!r.settled])).toEqual([[recentKey(newer), false], [recentKey(stored), true]]);
    await liveStop(ctx(ok({ ok: false, code: 'unreachable' })), 'k8');
    expect(patched('k8')).toMatchObject({ state: 'unknown', code: 'stop_unconfirmed' });
    expect(loadRecent().rows.find((r) => recentKey(r) === recentKey(stored))?.settled).toBeUndefined();
  });
});

describe('double presses and dropped options', () => {
  afterEach(() => void vi.useRealTimers());

  it('source warming offers manual Retry after seven unsent opens', async () => {
    vi.useFakeTimers();
    let opens = 0;
    const m = { open: async () => (opens++, ok({ ok: false, code: 'source_warming', notSent: true })) } as unknown as RunOpen;
    ops.addLaunch(row('warm'));
    await liveOpen({ m, target: TARGET }, 'warm', starter, {});
    await vi.advanceTimersByTimeAsync(70_000);
    expect(opens).toBe(7);
    expect(rowView(patched('warm') as OpenApp)).toMatchObject({ key: 'fail.warmingManual', primary: 'retry', live: false });
  });

  it('publishes a quick successful exit and its exit code together, with no stale step', async () => {
    const m = {
      open: async (_req: unknown, { onProgress }: { onProgress: (e: unknown) => void }) => {
        onProgress({ state: 'starting', phase: 'execute' });
        onProgress({ state: 'exited', phase: 'execute', exit_code: 0 });
        return ok({ state: 'exited', exit_code: 0 });
      },
    } as unknown as RunOpen;
    ops.addLaunch(row('exited'));
    const observed: string[] = [];
    const unsubscribe = ops.subscribe(() => observed.push(rowView(patched('exited') as OpenApp).key));
    try {
      await liveOpen({ m, target: TARGET }, 'exited', starter, {});
      expect(observed).toContain('st.done');
      expect(observed).not.toContain('st.error');
      expect(patched('exited')).toMatchObject({ state: 'exited', exitCode: 0, phase: undefined });
    } finally {
      unsubscribe();
    }
  });

  it('the source-warming rerun starts nothing once another Open of the same app is under way', async () => {
    vi.useFakeTimers();
    let opens = 0;
    const m = { open: async () => (opens++, ok({ ok: false, code: 'source_warming', notSent: true })) } as unknown as RunOpen;
    ops.addLaunch(row('w1'));
    await liveOpen({ m, target: TARGET }, 'w1', starter, {});
    expect(patched('w1')).toMatchObject({ state: 'not_started', code: 'source_warming' });
    // The person opens it again meanwhile: a new row of the same app is starting.
    ops.addLaunch(row('w2'));
    await vi.advanceTimersByTimeAsync(15000);
    expect(opens).toBe(1);
  });

  it('an access code shown after the handle came by progress is still recorded as asked (asks_code)', async () => {
    const m = {
      open: async (_req: unknown, o: { onProgress: (e: unknown) => void }) => {
        o.onProgress({ state: 'starting', handle: HANDLE });
        return ok({ state: 'starting', handle: HANDLE, access: { name: 'JUPYTER_TOKEN', value: 'code-1' } });
      },
      watch: async () => ok({ state: 'ready' }),
    } as unknown as RunOpen;
    ops.addLaunch(row('a1'));
    await liveOpen({ m, target: TARGET }, 'a1', starter, {});
    expect(loadRecent().rows[0]?.asks_code).toBe(true);
    expect(JSON.stringify(loadRecent())).not.toContain('code-1');
  });

  it('a reopen keeps its plain request for Retry (never a made-up candidate id)', async () => {
    ops.addLaunch(row('r1'));
    await liveOpen({ m: null, target: null }, 'r1', searchRow, {}, true);
    expect(itemFor('r1')?.reopen).toBe(true);
  });

  it('Forget\'s Undo after an account switch writes nothing to the new account\'s list', () => {
    const stored = fromHandle(HANDLE, { name: 'JupyterLab' }, 1)!;
    saveRecent(addRecent(loadRecent(), stored));
    ops.addLaunch(row('f1'));
    ops.bind('f1', stored);
    const undo = liveForget('f1');
    ops.reset();
    undo();
    expect(loadRecent().rows).toHaveLength(0);
    expect(ops.get().launches).toHaveLength(0);
  });
});

describe('run-open edge cases: second presses and late answers', () => {
  afterEach(() => vi.useRealTimers());

  it('a launch forgotten while starting keeps its handle; Undo brings back a row that is read back, not stuck at starting', async () => {
    let release: (r: RunResult) => void = () => {};
    let progress: ((e: unknown) => void) | null = null;
    const { m, calls } = machine({ status: () => ok({ state: 'running' }) });
    (m as unknown as { open: unknown }).open = (_req: unknown, o: { onProgress: (e: unknown) => void }) => {
      progress = o.onProgress;
      return new Promise<RunResult>((res) => (release = res));
    };
    const c: LiveCtx = { m, target: TARGET };
    ops.addLaunch(row('f1'));
    const p = liveOpen(c, 'f1', starter, {});
    await sentOpen(() => progress !== null);
    const undo = liveForget('f1', c);
    progress!({ state: 'starting', handle: HANDLE });
    release(ok({ state: 'running', handle: HANDLE }));
    await p;
    expect(ops.get().runs.has('f1')).toBe(true);
    expect(loadRecent().rows).toHaveLength(0); // forgotten: not on the recent list
    undo();
    await tick();
    expect(loadRecent().rows).toHaveLength(1);
    expect(patched('f1').state).toBe('running');
    expect(calls).toContain('status');
  });

  it('a second handle with a new command id (COMMAND_ID_EXISTS retry) replaces the first on the row and the recent list', async () => {
    const second: RunHandle = { ...HANDLE, command_id: 8 };
    const m = {
      open: async (_req: unknown, o: { onProgress: (e: unknown) => void }) => {
        o.onProgress({ handle: HANDLE });
        o.onProgress({ handle: second });
        return ok({ state: 'starting', handle: second });
      },
      watch: async () => ok({ state: 'ready' }),
    } as unknown as RunOpen;
    ops.addLaunch(row('c1'));
    await liveOpen({ m, target: TARGET }, 'c1', starter, {});
    expect(ops.get().runs.get('c1')?.command_id).toBe(8);
    expect(loadRecent().rows.map((r) => r.command_id)).toEqual([8]);
  });

  it('a definite unsent failure after an early handle drops the stored row (no "Check" forever after a reload)', async () => {
    const m = {
      open: async (_req: unknown, o: { onProgress: (e: unknown) => void }) => {
        o.onProgress({ handle: HANDLE });
        return ok({ ok: false, code: 'couldnt_start', notSent: true });
      },
    } as unknown as RunOpen;
    ops.addLaunch(row('u1'));
    await liveOpen({ m, target: TARGET }, 'u1', starter, {});
    expect(loadRecent().rows).toHaveLength(0);
    expect(ops.get().runs.has('u1')).toBe(false);
    expect(patched('u1')).toMatchObject({ state: 'not_started', code: 'couldnt_start' });
  });

  it('a Check that waited reads nothing once a Restart has the row (any other busy action, not only Stop)', async () => {
    let gate: () => void = () => {};
    const { m, calls } = machine({});
    (m as unknown as { status: unknown }).status = () => (calls.push('status'), new Promise<RunResult>((res) => (gate = () => res(ok({ state: 'running' })))));
    ops.addLaunch(row('b1'));
    ops.bind('b1', fromHandle(HANDLE, { name: 'JupyterLab' }, 1)!);
    ops.patch('b1', { state: 'stopped', code: '' });
    const p = liveCheck({ m, target: TARGET }, 'b1');
    await tick();
    ops.patch('b1', { busy: 'restart' });
    gate();
    await p;
    expect(patched('b1').state).toBe('stopped');
  });

  it('the warming rerun of another computer\'s row is not replaced by this computer\'s Open of the same app', async () => {
    vi.useFakeTimers();
    let opens = 0;
    const m = { open: async () => (opens++, ok({ ok: false, code: 'source_warming', notSent: true })) } as unknown as RunOpen;
    ops.addLaunch(row('x1'));
    await liveOpen({ m, target: TARGET }, 'x1', starter, {});
    ops.addLaunch({ ...row('x2'), computer: 'e'.repeat(24) });
    await vi.advanceTimersByTimeAsync(15000);
    expect(opens).toBe(2);
  });

  it('a superseded warming row says it was replaced, not cancelled', async () => {
    vi.useFakeTimers();
    const m = { open: async () => ok({ ok: false, code: 'source_warming', notSent: true }) } as unknown as RunOpen;
    ops.addLaunch(row('y1'));
    await liveOpen({ m, target: TARGET }, 'y1', starter, {});
    ops.addLaunch(row('y2'));
    await vi.advanceTimersByTimeAsync(15000);
    expect(patched('y1')).toMatchObject({ state: 'not_started', code: 'replaced' });
  });
});

describe('run-open edge cases: holds across a reload', () => {
  afterEach(() => vi.useRealTimers());

  it('forgetting a "Getting ready" row cancels its queued Open: nothing starts hidden', async () => {
    vi.useFakeTimers();
    let opens = 0;
    const m = { open: async () => (opens++, ok({ ok: false, code: 'source_warming', notSent: true })) } as unknown as RunOpen;
    ops.addLaunch(row('g1'));
    await liveOpen({ m, target: TARGET }, 'g1', starter, {});
    const undo = liveForget('g1');
    await vi.advanceTimersByTimeAsync(15000);
    expect(opens).toBe(1);
    undo();
    expect(patched('g1')).toMatchObject({ state: 'not_started', code: 'cancelled' });
  });

  it('a Check of the old command never writes over the replacement command (rebind fences reads)', async () => {
    let answer: (r: RunResult) => void = () => {};
    const { m } = machine({});
    (m as unknown as { status: unknown }).status = () => new Promise<RunResult>((res) => (answer = res));
    ops.addLaunch(row('h1'));
    ops.bind('h1', fromHandle(HANDLE, { name: 'JupyterLab' }, 1)!);
    const c: LiveCtx = { m, target: TARGET };
    const p = liveCheck(c, 'h1');
    await tick();
    // The Open's retry announces command 8; its outcome is unknown.
    const m2 = { open: async () => ok({ state: 'unknown', handle: { ...HANDLE, command_id: 8 } }) } as unknown as RunOpen;
    await liveOpen({ m: m2, target: TARGET }, 'h1', starter, {});
    answer(ok({ state: 'running' }));
    await p;
    expect(patched('h1').state).toBe('unknown');
    expect(ops.get().runs.get('h1')?.command_id).toBe(8);
  });

  it('a newer Open the person made and stopped meanwhile still replaces the waiting one', async () => {
    vi.useFakeTimers();
    let opens = 0;
    const m = { open: async () => (opens++, ok({ ok: false, code: 'source_warming', notSent: true })) } as unknown as RunOpen;
    ops.addLaunch({ ...row('n1'), startedAt: 1 });
    await liveOpen({ m, target: TARGET }, 'n1', starter, {});
    ops.addLaunch({ ...row('n2'), startedAt: 2 });
    ops.patch('n2', { state: 'stopped', code: '' });
    await vi.advanceTimersByTimeAsync(15000);
    expect(opens).toBe(1);
    expect(patched('n1')).toMatchObject({ code: 'replaced' });
  });

  it('a Restart whose context ended while it stopped starts nothing ("gone")', async () => {
    let release: (r: RunResult) => void = () => {};
    const { m } = machine({});
    (m as unknown as { close: unknown }).close = () => new Promise<RunResult>((res) => (release = res));
    ops.addLaunch(row('s1'));
    ops.bind('s1', fromHandle(HANDLE, { name: 'JupyterLab' }, 1)!);
    let relaunched = 0;
    const p = liveRestart({ m, target: TARGET }, 's1', () => relaunched++);
    await tick();
    ops.reset();
    release(ok({ state: 'stopped', code: 'stopped' }));
    expect(await p).toBe('gone');
    expect(relaunched).toBe(0);
  });

  it('Open again by name keeps the opening mode chosen in Options', () => {
    expect(openRequest(searchRow, { opensIn: 'screen' }, true)).toMatchObject({ app: 'htop', opensIn: 'window' });
    expect(openRequest(searchRow, { opensIn: 'web' }, true)).not.toHaveProperty('opensIn');
  });
});
