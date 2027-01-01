// ctx.switches.test.tsx: another account, realm or computer, a sign-out or a page change while a read is still out. The answer of the old
// one is never shown and never lands in the cache of the new one, also right after pages were opened, which draws no reader again.
// drawn: which answer a mounted reader still shows after a switch is only known from the mounted hook.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { bump, setIdentity, setTarget, setView, shownCore, snapshot, type Target } from './ctx';
import { defineMutation, defineQuery, queryClient, useCore } from './query';
import { beginSwitch, endAccount } from './realm';
import { defineRoute } from './routes';
import { coreSource } from './source';
import { boot, deferred, onFetch, OTHER, R1, R2, settle, signIn, TARGET, UID, type Reply } from './test/env';

const read = defineRoute<{ data?: { v?: string } }>({ method: 'GET', path: '/auth/tokens', scope: 'base' });
const agentRead = defineRoute<{ data?: { v?: string } }>({ method: 'GET', path: '/version', scope: 'agent' });
const change = defineRoute<{ ok?: number }, { name: string }>({ method: 'POST', path: '/auth/tokens/rename', scope: 'base', body: ['name'] });
const list = defineQuery(read, { select: (r) => r?.data?.v ?? null });
const version = defineQuery(agentRead, { select: (r) => r?.data?.v ?? null });
const rename = defineMutation(change, { input: (name: string) => ({ body: { name } }), reads: [list] });
const page = coreSource('switches', { reads: { tokens: { route: read, select: (r: { data?: { v?: string } }) => r?.data?.v ?? null } } } as never);
const C2: Target = { project: { id: 'p2' }, container: { id: 'c2', server_name: 'sv2' } };
const said = (v: string): Reply => ({ status: 200, body: { data: { v } } });

/** Everything that was on screen, in order: one read of a definition, one of a page's source, one of the computer's agent. */
function open() {
  const shown: { list: unknown; source: unknown; agent: unknown; account: string | null }[] = [];
  function Probe() {
    const { account } = useCore();
    shown.push({ list: list.use(undefined).data, source: page.useQuery<string | null>('tokens').data, agent: version.use(undefined).data, account });
    return null;
  }
  render(<QueryClientProvider client={queryClient}><Probe /></QueryClientProvider>);
  return { shown, now: () => shown[shown.length - 1]!, ever: (v: string) => shown.some((x) => x.list === v || x.source === v || x.agent === v) };
}
/** The first requests wait until `late` is called, and answer 'old' then; every later one answers 'new'. */
function slowFirst() {
  const gate = deferred();
  let holding = true;
  onFetch(async (c) => {
    if (c.method !== 'GET') return { status: 200, body: { ok: 1 } };
    if (holding) { await gate.p; return said('old'); }
    return said(c.url.includes('sv2') ? 'second computer' : 'new');
  });
  return { next: () => { holding = false; }, late: async () => { await act(async () => { gate.res(); await settle(); }); } };
}
/** What the cache holds under the account, realm and generation shown now. */
const cachedNow = () => {
  const s = snapshot();
  return queryClient.getQueryCache().getAll().filter((q) => q.queryKey[1] === s.account && q.queryKey[2] === s.realm && q.queryKey[3] === s.gen).map((q) => JSON.stringify(q.state.data ?? null));
};
const pages = () => { setView('/bots'); setView('/computers'); setView('/bots'); };
const start = async (o: Parameters<typeof boot>[0] = { realm: R1 }) => {
  boot(o);
  queryClient.clear();
  const wire = slowFirst(), view = open();
  await act(async () => { await settle(); });
  await act(async () => { pages(); await settle(); });
  wire.next();
  return { wire, view };
};
const onlyNew = async (wire: ReturnType<typeof slowFirst>, view: ReturnType<typeof open>) => {
  await act(async () => { pages(); await settle(); });
  await wire.late();
  await act(async () => { pages(); await settle(); });
  expect(view.ever('old')).toBe(false);
  expect(view.now()).toMatchObject({ list: 'new', source: 'new' });
  expect(cachedNow().some((x) => x.includes('old'))).toBe(false);
};
afterEach(() => { cleanup(); });

describe('a switch while a read is out', () => {
  it('to another realm', async () => {
    const { wire, view } = await start();
    await act(async () => { await beginSwitch(R2).done; await settle(); });
    expect(shownCore().realm).toBe(R2);
    await onlyNew(wire, view);
  });

  it('to another realm and back', async () => {
    const { wire, view } = await start();
    await act(async () => { await beginSwitch(R2).done; setView('/files'); await beginSwitch(R1).done; await settle(); });
    expect(shownCore().realm).toBe(R1);
    await onlyNew(wire, view);
  });

  it('to another computer: only what that computer answers', async () => {
    const { wire, view } = await start();
    await act(async () => { setView('/files'); setTarget(C2); await settle(); });
    expect(shownCore().target).toBe(C2);
    await wire.late();
    expect(view.now().agent).toBe('second computer');
    expect(view.shown.some((x) => x.agent === 'old')).toBe(false);
    // Back on the first one, which is asked again: nothing of the second one stays.
    const before = view.shown.length;
    await act(async () => { setView('/bots'); setTarget(TARGET); await settle(); });
    expect(view.now().agent).toBe('new');
    expect(view.shown.slice(before).some((x) => x.agent === 'second computer')).toBe(false);
  });

  // The page belongs to the account it was loaded for: for another one it reads nothing until it is loaded anew.
  it('to another account: nothing of the old one, and nothing more is read', async () => {
    const { wire, view } = await start();
    await act(async () => { signIn(OTHER); bump('account'); setIdentity({ id: OTHER, banned: false }); await settle(); });
    expect(view.now().account).toBe(OTHER);
    await act(async () => { pages(); await settle(); });
    await wire.late();
    await act(async () => { pages(); await settle(); });
    expect(view.ever('old')).toBe(false);
    expect(view.now()).toMatchObject({ list: undefined, source: undefined, agent: undefined });
    expect(cachedNow().some((x) => x.includes('old'))).toBe(false);
  });

  it('to another account in another tab, noticed at the next page', async () => {
    const { wire, view } = await start({ realm: R1, identity: false });
    expect(view.now().account).toBe(UID);
    signIn(OTHER);
    await act(async () => { setView('/files'); await settle(); });
    expect(view.now().account).toBe(OTHER);
    expect(shownCore().account).toBe(snapshot().account);
    await wire.late();
    expect(view.ever('old')).toBe(false);
    expect(cachedNow().some((x) => x.includes('old'))).toBe(false);
  });

  it('signed out and in again', async () => {
    const { wire, view } = await start();
    await act(async () => { endAccount('signout'); setView('/plans'); await settle(); });
    await act(async () => { signIn(UID, 'sid0000000000002'); bump('account'); setIdentity({ id: UID, banned: false }); await settle(); });
    await wire.late();
    expect(view.ever('old')).toBe(false);
    expect(cachedNow().some((x) => x.includes('old'))).toBe(false);
  });

  it('a change sent before the switch marks nothing of the new realm', async () => {
    boot({ realm: R1 });
    queryClient.clear();
    const gate = deferred();
    onFetch(async (c) => { if (c.method === 'POST') { await gate.p; return { status: 200, body: { ok: 1 } }; } return said(shownCore().realm === R1 ? 'old' : 'new'); });
    let hook: ReturnType<typeof rename.use> | null = null;
    function Sender() { hook = rename.use(); return null; }
    const view = open();
    render(<QueryClientProvider client={queryClient}><Sender /></QueryClientProvider>);
    await act(async () => { await settle(); });
    let sent!: Promise<{ outcome: string }>;
    await act(async () => { sent = hook!.run('x') as Promise<{ outcome: string }>; await settle(); });
    await act(async () => { setView('/files'); await beginSwitch(R2).done; pages(); await settle(); });
    await act(async () => { gate.res(); await settle(); });
    expect((await sent).outcome).not.toBe('done');
    expect(view.now()).toMatchObject({ list: 'new', source: 'new' });
    expect(cachedNow().some((x) => x.includes('old'))).toBe(false);
  });
});

describe('pages alone', () => {
  it('lose nothing: the answer still out is shown when it comes, and nothing is asked twice', async () => {
    const { wire, view } = await start();
    const asked = queryClient.getQueryCache().getAll().length;
    await act(async () => { pages(); await settle(); });
    await wire.late();
    expect(view.now()).toMatchObject({ list: 'old', source: 'old', agent: 'old' });
    expect(queryClient.getQueryCache().getAll().length).toBe(asked);
  });
});
