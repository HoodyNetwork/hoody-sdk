// letGoConfirmed: a send whose page is gone (reloaded or closed mid-send) goes before its stamp is stale, only for a change
// declared `confirmable`, only when that page's browser lock is free and only when the server confirmed its own key. Every
// other change keeps its two minutes: a change not declared, a page that still lives, an answer that confirms nothing, a
// host whose locks prove nothing, a send that moved while the server was asked.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIFE_WAIT_MS, readChanges, SENDING_HEARTBEAT_MS, SENDING_STALE_MS, writeChanges } from './change-store';
import * as C from './changes';
import { setIdentity, bump, setRealm } from './ctx';
import { boot, R1, R2 } from './test/env';
import { installWebLocks, type WebLocks } from './test/web-locks';

const BY = 's:bots:say';
const metaOf = (base: string, by = BY) => ({ base: `lock:${base}`, target: { project: { id: 'p1' }, container: { id: 'c1' } }, realm: R1, identity: { botKey: 'c1~r~builds' }, by });
const outs: Array<() => void> = [];
let locks: WebLocks;
const turns = async (n = 40) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };

/** Page A sends and gets no answer yet; from here on this is page B on the same storage. */
async function sentByA(o: { base?: string; confirmable?: boolean; by?: string } = {}) {
  const base = o.base ?? 'bots.say', scope = C.realmScoped(`lock:${base}`);
  let answer: (v: { outcome: 'pending' | 'done'; idem: string }) => void = () => {};
  const send = vi.fn((_k: string | undefined) => new Promise<{ outcome: 'pending' | 'done'; idem: string }>((r) => { answer = r; }));
  outs.push(() => answer({ outcome: 'pending', idem: 'K1' }));
  const done = locks.asClient('A', () => C.guarded(scope, 'd', send, metaOf(base, o.by), 'bytes', 'K1', undefined, undefined, o.confirmable));
  await turns();
  expect(send).toHaveBeenCalledTimes(1);
  C.reloadChangesForTests();
  return { scope, base, done, answer: (v: { outcome: 'pending' | 'done'; idem: string }) => answer(v) };
}
const sending = (base = 'bots.say') => C.sendingChanges(base).length;
const press = (scope: string, base = 'bots.say', by = BY) => {
  const send = vi.fn(async () => ({ outcome: 'done' as const }));
  return C.guarded(scope, 'd', send, metaOf(base, by), 'other', 'K2').then((r) => ({ r, sent: send.mock.calls.length }));
};

beforeEach(() => { locks = installWebLocks(); boot({ realm: R1 }); });
afterEach(async () => { vi.useRealTimers(); for (const o of outs.splice(0)) o(); await turns(5); });

describe('a confirmable send whose page is gone', () => {
  it('goes once the server confirms its own key, and the next one is sent', async () => {
    const a = await sentByA({ confirmable: true });
    expect(await press(a.scope)).toMatchObject({ r: { outcome: 'not_sent', code: 'BUSY' }, sent: 0 });
    locks.closeClient('A');
    const asked = vi.fn(async (_key: string, _identity: unknown) => true);
    expect(await C.letGoConfirmed(a.scope, 'd', BY, asked)).toBe(true);
    expect(asked.mock.calls).toEqual([['K1', { botKey: 'c1~r~builds' }]]);
    expect(sending()).toBe(0);
    expect(C.heldChanges('bots.say')).toEqual([]);
    expect(await press(a.scope)).toMatchObject({ r: { outcome: 'done' }, sent: 1 });
  });

  it.each([
    ['no', async () => false],
    ['a read that fails', async () => { throw new Error('404'); }],
    ['anything but true', async () => ({ ok: true }) as unknown as boolean],
  ])('the server says %s: it stays, and reads as held after two minutes as ever', async (_what, asked) => {
    const a = await sentByA({ confirmable: true });
    locks.closeClient('A');
    expect(await C.letGoConfirmed(a.scope, 'd', BY, asked)).toBe(false);
    expect(sending()).toBe(1);
    expect(await press(a.scope)).toMatchObject({ r: { code: 'BUSY' }, sent: 0 });
    const old = readChanges()!.map((r) => ({ ...r, sending: { ...r.sending!, at: Date.now() - SENDING_STALE_MS - 1 } }));
    writeChanges(old);
    C.mergeStoredChanges();
    expect(sending()).toBe(0);
    expect(C.heldChanges('bots.say')).toEqual([expect.objectContaining({ key: 'K1' })]);
  });
});

describe('two tabs: the page that sends still lives', () => {
  it('the server is not even asked, and nothing else goes out until that page has its answer', async () => {
    const a = await sentByA({ confirmable: true });
    const asked = vi.fn(async () => true);
    expect(await C.letGoConfirmed(a.scope, 'd', BY, asked)).toBe(false);
    expect(asked).not.toHaveBeenCalled();
    expect(await press(a.scope)).toMatchObject({ r: { code: 'BUSY' }, sent: 0 });
  });

  it('a page that has its answer holds no lock any more', async () => {
    const a = await sentByA({ confirmable: true });
    expect(locks.held().filter((h) => h.name.startsWith('hub_send:'))).toHaveLength(1);
    a.answer({ outcome: 'done', idem: 'K1' });
    await a.done;
    await turns();
    expect(locks.held().filter((h) => h.name.startsWith('hub_send:'))).toEqual([]);
  });

  it('a press refused before it was sent holds none either', async () => {
    const a = await sentByA({ confirmable: true });
    const before = locks.held().filter((h) => h.name.startsWith('hub_send:')).length;
    const send = vi.fn(async () => ({ outcome: 'done' as const }));
    await C.guarded(a.scope, 'd', send, metaOf('bots.say'), 'x', 'K3', undefined, undefined, true);
    await turns();
    expect(send).not.toHaveBeenCalled();
    expect(locks.held().filter((h) => h.name.startsWith('hub_send:'))).toHaveLength(before);
  });
});

describe('what moved while the server was asked', () => {
  it.each([
    ['another account is shown', () => { setIdentity({ id: 'someone-else', banned: false }); bump('account'); }],
    ['another realm is shown', () => { setRealm(R2); bump('switch'); }],
    ['the stored send is another one', () => { writeChanges(readChanges()!.map((r) => ({ ...r, nonce: 'later' }))); }],
    ['its key is another one', () => { writeChanges(readChanges()!.map((r) => ({ ...r, key: 'K9' }))); }],
    ['its outcome was stored', () => { writeChanges(readChanges()!.map(({ sending: _s, ...r }) => ({ ...r, pending: true }))); }],
  ])('%s: the stored record stays', async (_what, move) => {
    const a = await sentByA({ confirmable: true });
    locks.closeClient('A');
    expect(await C.letGoConfirmed(a.scope, 'd', BY, async () => { move(); return true; })).toBe(false);
    expect(readChanges()).toHaveLength(1);
  });

  it('another sender of the same lock lets nothing go', async () => {
    const a = await sentByA({ confirmable: true });
    locks.closeClient('A');
    expect(await C.letGoConfirmed(a.scope, 'd', 's:feed:say', async () => true)).toBe(false);
    expect(sending()).toBe(1);
  });

  it('no second page ever lets it go twice', async () => {
    const a = await sentByA({ confirmable: true });
    locks.closeClient('A');
    const both = await Promise.all([C.letGoConfirmed(a.scope, 'd', BY, async () => true), C.letGoConfirmed(a.scope, 'd', BY, async () => true)]);
    expect(both.filter(Boolean)).toHaveLength(1);
  });
});

describe('a browser without locks', () => {
  it('none at all: nothing is sent, as ever, so nothing is left to let go', async () => {
    const scope = C.realmScoped('lock:bots.say');
    Object.defineProperty(navigator, 'locks', { configurable: true, writable: true, value: undefined });
    const send = vi.fn(async () => ({ outcome: 'done' as const }));
    expect((await C.guarded(scope, 'd', send, metaOf('bots.say'), 'bytes', 'K1', undefined, undefined, true)).outcome).toBe('not_sent');
    expect(send).not.toHaveBeenCalled();
    expect(readChanges() ?? []).toEqual([]);
  });

  it('the page gets no lock of its own: the send goes out as ever, names none, and keeps its two minutes even when its key is confirmed', async () => {
    const scope = C.realmScoped('lock:bots.say');
    let answer: (v: { outcome: 'pending' }) => void = () => {};
    outs.push(() => answer({ outcome: 'pending' }));
    const real = navigator.locks.request.bind(navigator.locks) as (...a: unknown[]) => Promise<unknown>;
    Object.defineProperty(navigator, 'locks', { configurable: true, writable: true, value: { request: (name: string, ...rest: unknown[]) => (name.startsWith('hub_send:') ? Promise.reject(new Error('NotSupportedError')) : real(name, ...rest)) } });
    const send = vi.fn((_k: string | undefined) => new Promise<{ outcome: 'pending' }>((r) => { answer = r; }));
    void C.guarded(scope, 'd', send, metaOf('bots.say'), 'bytes', 'K1', undefined, undefined, true);
    await turns();
    expect(send).toHaveBeenCalledTimes(1);
    expect(readChanges()![0]!.sending).toEqual({ tab: expect.any(String), at: expect.any(Number) });
    C.reloadChangesForTests();
    const asked = vi.fn(async () => true);
    expect(await C.letGoConfirmed(scope, 'd', BY, asked)).toBe(false);
    expect(asked).not.toHaveBeenCalled();
    expect(await press(scope)).toMatchObject({ r: { code: 'BUSY' }, sent: 0 });
    writeChanges(readChanges()!.map((r) => ({ ...r, sending: { ...r.sending!, at: Date.now() - SENDING_STALE_MS - 1 } })));
    C.mergeStoredChanges();
    expect(sending()).toBe(0);
    expect(C.heldChanges('bots.say')).toEqual([expect.objectContaining({ key: 'K1' })]);
  });
});

describe('the lock of a page that sends', () => {
  it('a lock request that hangs holds the press for a second at most: it goes out without one, and a late grant is given back', async () => {
    const real = navigator.locks.request.bind(navigator.locks) as (...a: unknown[]) => Promise<unknown>;
    let grant: () => void = () => {};
    Object.defineProperty(navigator, 'locks', { configurable: true, writable: true, value: { request: (name: string, ...rest: unknown[]) => (name.startsWith('hub_send:') ? new Promise<void>((r) => { grant = r; }).then(() => real(name, ...rest)) : real(name, ...rest)) } });
    const send = vi.fn(async () => ({ outcome: 'done' as const }));
    const t0 = Date.now();
    expect((await C.guarded(C.realmScoped('lock:bots.say'), 'd', send, metaOf('bots.say'), 'bytes', 'K1', undefined, undefined, true)).outcome).toBe('done');
    expect(Date.now() - t0).toBeLessThan(LIFE_WAIT_MS + 1000);
    expect(send).toHaveBeenCalledTimes(1);
    grant();
    await turns();
    expect(locks.held().filter((h) => h.name.startsWith('hub_send:'))).toEqual([]);
  });

  it('stays named in the stamp when the stamp is renewed', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let answer: (v: { outcome: 'pending' }) => void = () => {};
    outs.push(() => answer({ outcome: 'pending' }));
    void C.guarded(C.realmScoped('lock:bots.say'), 'd', () => new Promise<{ outcome: 'pending' }>((r) => { answer = r; }), metaOf('bots.say'), 'bytes', 'K1', undefined, undefined, true);
    await turns();
    const first = readChanges()![0]!;
    vi.advanceTimersByTime(SENDING_HEARTBEAT_MS + 1);
    await turns();
    const renewed = readChanges()![0]!;
    expect(renewed.t).not.toBe(first.t);
    expect(first.sending!.life).toEqual(expect.any(String));
    expect(renewed.sending!.life).toBe(first.sending!.life);
  });
});

describe('every other kind of change keeps its two minutes', () => {
  it.each(['billing.pay', 'server.order', 'computer.delete', 'computer.lifecycle', 'keys.create', 'mail.send', 'domains.order'])('%s: its page gone and its key confirmed, it stays', async (base) => {
    const a = await sentByA({ base, by: `s:page:${base}` });
    expect(readChanges()![0]!.sending).toEqual({ tab: expect.any(String), at: expect.any(Number) });
    locks.closeClient('A');
    const asked = vi.fn(async () => true);
    expect(await C.letGoConfirmed(a.scope, 'd', `s:page:${base}`, asked)).toBe(false);
    expect(asked).not.toHaveBeenCalled();
    expect(sending(base)).toBe(1);
    expect(await press(a.scope, base, `s:page:${base}`)).toMatchObject({ r: { code: 'BUSY' }, sent: 0 });
  });

  it('only a message to a Bot is declared so', () => {
    const src = join(__dirname, '..');
    const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) && !/\.test\./.test(n) ? [p] : []; });
    const declared = files(src).filter((f) => /\bconfirmable: true/.test(readFileSync(f, 'utf8'))).map((f) => f.slice(src.length + 1));
    expect(declared).toEqual(['pages/bots/data.ts']);
    expect(readFileSync(join(src, 'pages/bots/data.ts'), 'utf8').match(/\bconfirmable: true/g)).toHaveLength(1);
  }, 30_000);
});
