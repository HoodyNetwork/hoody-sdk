// Vitest: the page's own Bots read, through core and a live transport. A computer whose Bots read keeps
// failing, never read yet (status error, dataUpdatedAt 0), tells "signed out" exactly while the agent's latest refusal says so: an
// ordinary failure that turns into restriction_unknown offers the sign-in, and back again takes it away.
import { act, renderHook, waitFor } from '@app/testing';
import { CoreQueryProvider, containersRoute, queryClient } from '@core';
import { bump, capture } from '@core/ctx';
import { installTransport, startFixtureMode, type Transport } from '@core/transport';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { computerOf, useAgentLogin, useComputers } from './data';

it('offers Start only for a known stop, and waits for a restart or setup', () => {
  for (const status of ['stopped', 'paused']) expect(computerOf({ status }).state).toBe('stopped');
  for (const status of ['restarting', 'starting', 'creating', 'provisioning', 'pending', 'copying', 'claiming']) {
    expect(computerOf({ status }).state).toBe('starting');
  }
  for (const status of ['deleting', 'failed', 'host_reinstalled', 'unknown', null]) expect(computerOf({ status }).state).toBe('attention');
});

/** `code` '': the Bots read answers. `login`: what the agent's own status says when asked, and how often it was. */
type Answer = { status: number; body: unknown };
const NO_STATUS = (): Answer => ({ status: 503, body: { code: 'unavailable' } });
const w = { code: 'unavailable', sent: [] as string[], login: NO_STATUS, asked: 0, computers: ['c1'], lists: () => Promise.resolve() as Promise<void>, login2: null as null | Promise<void> };
const row = (id: string) => ({ id, name: id === 'c1' ? 'atlas' : id, status: 'running', project_id: 'p1', server_name: id === 'c1' ? 's1' : `s-${id}`, server: { name: 'n12' } });
const live: Transport = {
  hoody(method, url, _body, _opts, meta) {
    w.sent.push(`hoody ${method} ${url}`);
    if (meta?.route?.id === containersRoute.id) return Promise.resolve({ data: { computers: w.computers.map(row) } });
    return Promise.reject({ status: 503, code: w.code });
  },
  async fetch(url, init) {
    if (new URL(url).pathname.endsWith('/hoody/auth/status')) {
      w.asked += 1;
      if (w.login2) await w.login2;
      const { status, body } = w.login();
      return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
    }
    w.sent.push(`fetch ${init.method ?? 'GET'} ${url}`);
    if (w.code === '') await (new URL(url).hostname.includes('.s-c2.') ? new Promise<void>(() => {}) : w.lists());
    if (w.code === '') return Promise.resolve(new Response(JSON.stringify({ items: [] }), { status: 200, headers: { 'content-type': 'application/json' } }));
    return Promise.resolve(new Response(JSON.stringify({ code: w.code, message: 'refused' }), { status: 503, headers: { 'content-type': 'application/json' } }));
  },
};
const wrap = ({ children }: { children: ReactNode }) => <CoreQueryProvider>{children}</CoreQueryProvider>;

beforeEach(() => {
  bump('test-boot');
  startFixtureMode([], { realm: 'global', target: { project: { id: 'p1' }, container: { id: 'c1', server_name: 's1' } } });
  installTransport(live);
  queryClient.clear();
  Object.assign(w, { code: 'unavailable', sent: [], login: NO_STATUS, asked: 0, computers: ['c1'], lists: () => Promise.resolve(), login2: null });
});
afterEach(() => installTransport(null));

describe('a never-read Bots read whose refusal changes', () => {
  it('ordinary failure, then restriction_unknown, then ordinary again: agentOut follows the latest refusal', async () => {
    const h = renderHook(() => useComputers(), { wrapper: wrap });
    const c1 = () => h.result.current.data?.find((c) => c.id === 'c1');
    await waitFor(() => expect(c1()?.listState).toBe('failed'), { timeout: 10_000 });
    expect(c1()?.agentOut).toBeUndefined();
    w.code = 'daemon_paused';
    await act(async () => { expect(await h.result.current.rereadBots('c1')).toBe(false); });
    await waitFor(() => expect(c1()?.readError).toMatchObject({ code: 'daemon_paused', status: 503 }));
    w.code = 'restriction_unknown';
    await act(async () => { expect(await h.result.current.rereadBots('c1')).toBe(false); });
    await waitFor(() => expect(c1()?.agentOut).toBe(true), { timeout: 10_000 });
    expect(c1()?.listState).toBe('failed');
    w.code = 'unavailable';
    await act(async () => { expect(await h.result.current.rereadBots('c1')).toBe(false); });
    await waitFor(() => expect(c1()?.agentOut).toBeUndefined(), { timeout: 10_000 });
    expect(c1()?.listState).toBe('failed');
    // Every Bots read went to the flat routing node s1, never to the nested display name n12.
    const reads = w.sent.filter((x) => x.startsWith('fetch '));
    expect(reads.length).toBeGreaterThanOrEqual(3);
    expect(reads.filter((x) => !/^fetch GET https:\/\/[^/]*-1\.s1\./.test(x))).toEqual([]);
    expect(reads.filter((x) => x.includes('n12'))).toEqual([]);
    // None of these refusals is about the agent's own sign-in check: its status is not asked.
    expect(w.asked).toBe(0);
  }, 60_000);
});

// An agent whose Hoody key was deleted, after a restart: it refuses its Bots with restriction_unknown (above), or, on another path,
// "cannot be checked right now, retry in a moment" for good, with the code it also has for a platform that is away. Its status says `connected` and `auth_active` beside the refused key.
describe('a Bots read refused because the agent could not check its sign-in (service_unavailable)', () => {
  const READY = () => ({ connected: true, auth_active: true, account_id: capture().account, owner_fingerprint: 'fp1', restriction: 'none' });
  const REFUSED = () => ({ ...READY(), source: 'stored', restriction: 'unknown', restricted: false, last_error: { code: 'hoody_auth_expired', credential_rejected: true } });
  const mount = async () => {
    w.code = 'service_unavailable';
    const h = renderHook(() => useComputers(), { wrapper: wrap });
    const c1 = () => h.result.current.data?.find((c) => c.id === 'c1');
    await waitFor(() => expect(c1()?.listState).toBe('failed'), { timeout: 10_000 });
    await waitFor(() => expect(w.asked).toBeGreaterThan(0));
    return { h, c1 };
  };

  it('the key was refused: signed out, until a sign-in brings the Bots back', async () => {
    w.login = () => ({ status: 200, body: REFUSED() });
    const { h, c1 } = await mount();
    await waitFor(() => expect(c1()?.agentOut).toBe(true));
    expect(c1()?.listState).toBe('failed');
    // Signed in again, and the platform is away: a read to try again, no sign-in.
    w.login = () => ({ status: 200, body: READY() });
    await act(async () => { expect(await h.result.current.rereadBots('c1')).toBe(false); });
    await waitFor(() => expect(c1()?.agentOut).toBeUndefined());
    expect(c1()?.listState).toBe('failed');
    w.code = '';
    await act(async () => { expect(await h.result.current.rereadBots('c1')).toBe(true); });
    await waitFor(() => expect(c1()?.listState).toBe('ok'));
    expect(c1()?.agentOut).toBeUndefined();
  }, 60_000);

  // The page goes by two reads: the refused list, and the agent's own status (read every 60 s). After a sign-in both are read
  // again, wherever it was pressed: "is signed in" never stands beside "isn't signed in". 3 s: well before either poll.
  describe.each(['restriction_unknown', 'service_unavailable'])('signed in again after %s', (code) => {
    const page = async () => {
      w.code = code;
      w.login = () => ({ status: 200, body: REFUSED() });
      // `newBot`: the same computer in New Bot, over the page; none once New Bot is closed.
      const h = renderHook(({ open }: { open: boolean }) => {
        const list = useComputers();
        const c = list.data?.find((x) => x.id === 'c1');
        return { list, login: useAgentLogin(c, true), newBot: useAgentLogin(open ? c : undefined, true) };
      }, { wrapper: wrap, initialProps: { open: true } });
      const c1 = () => h.result.current.list.data?.find((c) => c.id === 'c1');
      await waitFor(() => expect(c1()?.agentOut).toBe(true), { timeout: 10_000 });
      await waitFor(() => expect(h.result.current.login.out).toBe(true), { timeout: 10_000 });
      w.code = '';
      w.login = () => ({ status: 200, body: READY() });
      return { h, c1 };
    };

    it('from the notice above the list: the status no longer says signed out', async () => {
      const { h, c1 } = await page();
      await act(async () => { expect(await h.result.current.list.rereadBots('c1')).toBe(true); });
      await waitFor(() => expect(c1()?.listState).toBe('ok'), { timeout: 3000 });
      await waitFor(() => expect(h.result.current.login.out).toBe(false), { timeout: 3000 });
    }, 60_000);

    it('from New Bot: the list behind it is read again', async () => {
      const { h, c1 } = await page();
      await act(async () => { expect(await h.result.current.login.reread()).toBe(true); });
      await waitFor(() => expect(h.result.current.login.out).toBe(false), { timeout: 3000 });
      await waitFor(() => expect(c1()?.agentOut).toBeUndefined(), { timeout: 3000 });
      await waitFor(() => expect(c1()?.listState).toBe('ok'), { timeout: 3000 });
    }, 60_000);

    // The toast follows `reread`: said while that one list is still out, "is signed in" would stand over "isn't signed in".
    it('from New Bot: it is done only once this computer\'s list has answered, and waits for no other computer\'s', async () => {
      w.computers = ['c1', 'c2'];
      const { h, c1 } = await page();
      let answer: () => void = () => {};
      const list = new Promise<void>((done) => { answer = done; });
      w.lists = () => list;
      let ready: boolean | undefined;
      const reread = h.result.current.newBot.reread().then((r) => { ready = r; });
      await waitFor(() => expect(h.result.current.login.out).toBe(false), { timeout: 3000 });
      await act(async () => { await new Promise((r) => { setTimeout(r, 100); }); });
      // Where the status alone tells the notice (service_unavailable), it is right already; the other goes by the list.
      expect([ready, c1()?.agentOut]).toEqual([undefined, code === 'restriction_unknown' ? true : undefined]);
      // The other computer's list never answers here.
      answer();
      await act(async () => { await reread; });
      expect(ready).toBe(true);
      await waitFor(() => expect(c1()?.agentOut).toBeUndefined(), { timeout: 3000 });
    }, 60_000);

    it.each(['before the page reads again', 'while the page reads again'])('New Bot was closed %s: the page behind it is right at once', async (when) => {
      const { h, c1 } = await page();
      const { reread } = h.result.current.newBot;
      let ready: boolean | undefined;
      if (when.startsWith('before')) {
        h.rerender({ open: false });
        await act(async () => { ready = await reread(); });
      } else {
        let answer: () => void = () => {};
        w.login2 = new Promise<void>((done) => { answer = done; });
        const out = reread().then((r) => { ready = r; });
        h.rerender({ open: false });
        w.login2 = null;
        answer();
        await act(async () => { await out; });
      }
      expect(ready).toBe(true);
      await waitFor(() => expect(h.result.current.login.out).toBe(false), { timeout: 3000 });
      await waitFor(() => expect(c1()?.agentOut).toBeUndefined(), { timeout: 3000 });
      await waitFor(() => expect(c1()?.listState).toBe('ok'), { timeout: 3000 });
    }, 60_000);
  });

  it.each([
    ['a signed-in agent (the platform is away)', () => ({ status: 200, body: READY() })],
    ['another account\'s agent', () => ({ status: 200, body: { ...REFUSED(), account_id: 'someone-else' } })],
    ['a status that cannot be read', NO_STATUS],
  ] as const)('%s is never told as signed out', async (_what, login) => {
    w.login = login;
    const { c1 } = await mount();
    await act(async () => { await new Promise((r) => { setTimeout(r, 50); }); });
    expect(c1()?.agentOut).toBeUndefined();
    expect(c1()?.listState).toBe('failed');
  }, 60_000);
});
