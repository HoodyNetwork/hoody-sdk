// Vitest on a live page: the read of the shown computer's agent status (useAgentLogin). A running agent lists its Bots without a
// sign-in, so only this read tells that it lost it. It is asked of a running computer whose Bots were read, and of no other; an
// answer that cannot be read says nothing; a sign-in reads it again.
import { CoreQueryProvider, queryClient } from '@core';
import { boot, calls, onFetch, settle, UID, type Reply } from '@core/test/env';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { registerTargets, useAgentLogin, type Computer } from './data';

const comp = (over: Partial<Computer> = {}): Computer => ({ id: 'c1', name: 'atlas', server: 'n1', flag: 'SG', state: 'running', listState: 'ok', suspended: 0, hasMore: false, ...over });
const READY = { auth_active: true, account_id: UID, owner_fingerprint: 'fp1', restriction: 'none' };
const ENDED = { ...READY, last_error: { credential_rejected: true } };
const flush = async () => {
  for (let i = 0; i < 20; i++) await settle();
};
const isStatus = (url: string) => new URL(url).pathname.endsWith('/hoody/auth/status');
const reads = () => calls.filter((c) => c.method === 'GET' && isStatus(c.url)).length;
let answer: Reply;

beforeEach(() => {
  boot();
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
  onFetch((c) => (isStatus(c.url) ? answer : { status: 200, body: { data: {} } }));
});

async function mount(c: Computer | undefined, hasBots = true) {
  const h = renderHook(() => useAgentLogin(c, hasBots), { wrapper: CoreQueryProvider });
  await act(flush);
  return h;
}

it('an ended sign-in is told, with Bots on the computer or without', async () => {
  answer = { status: 200, body: ENDED };
  expect((await mount(comp())).result.current.out).toBe(true);
  expect((await mount(comp(), false)).result.current.out).toBe(true);
  expect(reads()).toBeGreaterThan(0);
});

it('the list of Bots was refused because the agent is signed out (its key was deleted, then a restart): told all the same, for New Bot', async () => {
  const out = comp({ listState: 'failed', agentOut: true });
  // As such an agent answered on a real computer.
  answer = { status: 200, body: { connected: true, auth_active: true, source: 'stored', account_id: UID, restriction: 'unknown', restricted: false, last_error: { code: 'hoody_auth_expired', credential_rejected: true } } };
  expect((await mount(out)).result.current.out).toBe(true);
  queryClient.clear();
  answer = { status: 200, body: READY };
  expect((await mount(out)).result.current.out).toBe(false);
});

it('no sign-in at all is told only of a computer that has Bots', async () => {
  answer = { status: 200, body: { auth_active: false } };
  expect((await mount(comp())).result.current.out).toBe(true);
  expect((await mount(comp(), false)).result.current.out).toBe(false);
});

it.each([
  ['a signed-in agent', { status: 200, body: READY }],
  ['another account\'s agent', { status: 200, body: { ...ENDED, account_id: 'someone-else' } }],
  ['an answer that says nothing', { status: 200, body: {} }],
  ['a read that failed', { status: 503, body: { error: 'unavailable' } }],
] as const)('%s is never told as signed out', async (_what, a) => {
  answer = a;
  expect((await mount(comp())).result.current.out).toBe(false);
});

it.each([
  ['no computer is shown', undefined],
  ['it is stopped', comp({ state: 'stopped' })],
  ['its Bots could not be read', comp({ listState: 'failed' })],
  ['its Bots are being read', comp({ reading: true })],
  ['it is not one of the listed computers', comp({ id: 'c9' })],
] as const)('is not asked while %s', async (_what, c) => {
  answer = { status: 200, body: ENDED };
  expect((await mount(c)).result.current.out).toBe(false);
  expect(reads()).toBe(0);
});

it('told as signed out, and the next read fails: nothing is said, because it is not known now', async () => {
  answer = { status: 200, body: ENDED };
  const h = await mount(comp());
  expect(h.result.current.out).toBe(true);
  answer = { status: 403, body: { error: 'forbidden' } };
  await act(async () => { await h.result.current.reread(); await flush(); });
  expect(h.result.current.out).toBe(false);
});

it('was signed in, is not any more (the Hub\'s sign-out, or the key ran out): told by the page\'s own next read, with Bots or without', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  try {
    answer = { status: 200, body: READY };
    const h = await mount(comp(), false);
    expect(h.result.current.out).toBe(false);
    const before = reads();
    answer = { status: 200, body: ENDED };
    // Nobody presses anything: the page reads it again within a minute.
    await act(async () => { vi.advanceTimersByTime(61_000); await flush(); });
    expect(reads()).toBeGreaterThan(before);
    expect(h.result.current.out).toBe(true);
    // Signed in again: gone the same way.
    answer = { status: 200, body: READY };
    await act(async () => { vi.advanceTimersByTime(61_000); await flush(); });
    expect(h.result.current.out).toBe(false);
    h.unmount();
  } finally {
    vi.useRealTimers();
  }
});

it('the page goes on to another computer: a reread asked for the first one never answers with the other\'s sign-in', async () => {
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }, { id: 'c2', project_id: 'p2', server_name: 'sv2' }]);
  let held: null | (() => void) = null;
  let hold = false;
  onFetch((c) => {
    if (!isStatus(c.url)) return { status: 200, body: { data: {} } };
    if (new URL(c.url).host.includes('c2')) return { status: 200, body: READY };
    return hold ? new Promise<Reply>((done) => { held = () => { done({ status: 200, body: ENDED }); }; }) : { status: 200, body: ENDED };
  });
  const h = renderHook(({ c }) => useAgentLogin(c, true), { wrapper: CoreQueryProvider, initialProps: { c: comp() } });
  await act(flush);
  expect(h.result.current.out).toBe(true);
  const first = h.result.current.reread;
  // While the read of the first one is out, the page opens a Bot on the other computer, whose agent is signed in.
  hold = true;
  let ok: boolean | undefined;
  const asked = first().then((r) => { ok = r; });
  await act(flush);
  expect(held).not.toBeNull();
  h.rerender({ c: comp({ id: 'c2', name: 'cinder' }) });
  await act(async () => { await flush(); held!(); await flush(); await asked; });
  expect(h.result.current.out).toBe(false);
  expect(ok).toBe(false);
  // Asked only after the page went on: the same.
  await act(async () => { ok = await first(); await flush(); });
  expect(ok).toBe(false);
  // The other computer's own reread tells its own sign-in.
  await act(async () => { ok = await h.result.current.reread(); await flush(); });
  expect(ok).toBe(true);
});

it.each([['signed in', READY, true], ['signed out', ENDED, false], ['not readable', {}, false]] as const)('a reread asked for the first computer after the page went on: that one is asked by its own id (%s)', async (_what, first, ready) => {
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }, { id: 'c2', project_id: 'p2', server_name: 'sv2' }]);
  let of1: unknown = ENDED;
  // The other computer says the opposite, so its answer can never pass for the first one's.
  onFetch((c) => (isStatus(c.url) ? { status: 200, body: new URL(c.url).host.includes('c2') ? (ready ? ENDED : READY) : of1 } : { status: 200, body: { data: {} } }));
  // The page behind New Bot goes on showing the first one.
  const h = renderHook(({ c }) => { const page = useAgentLogin(comp(), true); return { page, newBot: useAgentLogin(c, true) }; }, { wrapper: CoreQueryProvider, initialProps: { c: comp() } });
  await act(flush);
  const { reread } = h.result.current.newBot;
  h.rerender({ c: comp({ id: 'c2', name: 'cinder' }) });
  await act(flush);
  of1 = first;
  let ok: boolean | undefined;
  await act(async () => { ok = await reread(); await flush(); });
  expect(ok).toBe(ready);
  expect(h.result.current.page.ready).toBe(ready);
});

it('a sign-in reads it again: gone once the agent is signed in, still there when it is not', async () => {
  answer = { status: 200, body: ENDED };
  const h = await mount(comp());
  let ok: boolean | undefined;
  await act(async () => { ok = await h.result.current.reread(); await flush(); });
  expect(ok).toBe(false);
  expect(h.result.current.out).toBe(true);
  answer = { status: 200, body: READY };
  await act(async () => { ok = await h.result.current.reread(); await flush(); });
  expect(ok).toBe(true);
  expect(h.result.current.out).toBe(false);
});
