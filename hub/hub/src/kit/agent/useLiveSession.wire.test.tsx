// useLiveSession through core's real live wrapper (liveApi), observed at the fetch boundary. The page starts in All realms,
// so the conversation read, the model change, its read-back and Check again must each name the chat's realm on the wire,
// also after the page moved to another realm mid-change. An unproven change belongs to the account that sent it: the
// next account on this process never sees it and never reads it back.
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bump, initCore, setIdentity, setRealm } from '../../core/ctx';
import { readPage, tokenRealmOf } from '../../core/session';
import { boot, calls, deferred, onFetch, OTHER, R1, R2, signIn, TARGET, UID, type Call, type Reply } from '../../core/test/env';
import { installTransport } from '../../core/transport';
import { forgetLiveAttempts, useLiveSession } from './useLiveSession';

const W = {
  model: 'hoody-ai/hoody-free',
  lands: true,
  holdWrites: false,
  heldWrites: [] as Array<() => void>,
};
const CHANGE = { field: 'model', value: 'openai/o9' } as const;

const agentCalls = () => calls.filter((c) => c.url.includes('/api/v1/agent/'));
const sessionReads = () => agentCalls().filter((c) => c.method === 'GET' && /\/sessions\/s1(\?|$)/.test(c.url));
const realmOf = (c: Call) => new URL(c.url).searchParams.get('realm');

function answer(c: Call): Reply | Promise<Reply> {
  const path = new URL(c.url).pathname;
  if (c.method === 'GET' && path.endsWith('/sessions/s1')) return { status: 200, body: { session: { id: 's1', model: W.model, agent: 'general', state: 'idle', realm: R2 } } };
  if (c.method === 'PATCH' && path.endsWith('/sessions/s1/model')) {
    if (W.lands) W.model = c.body.model as string;
    const r: Reply = { status: 200, body: { status: 'ok', persisted: true, scope: 'session' } };
    if (!W.holdWrites) return r;
    const d = deferred<Reply>();
    W.heldWrites.push(() => d.res(r));
    return d.p;
  }
  return { status: 404, body: { code: 'not_found' } };
}

function signInAs(uid: string, sid: string) {
  signIn(uid, sid);
  const page = readPage();
  initCore({ page, tokenRealm: tokenRealmOf(page) });
  setIdentity({ id: uid, banned: false });
  bump('account');
}

const mount = () => renderHook(() => useLiveSession(TARGET, 's1', undefined, false, R2));
const ready = async (h: ReturnType<typeof mount>) => { await waitFor(() => expect(h.result.current.phase).toBe('done')); await waitFor(() => expect(h.result.current.running).toBe(false)); };
const flush = async () => { await act(async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)); }); };

beforeEach(() => {
  boot({ realm: 'all' });
  onFetch(answer);
  forgetLiveAttempts();
  W.model = 'hoody-ai/hoody-free';
  W.lands = true;
  W.holdWrites = false;
  W.heldWrites = [];
});
afterEach(() => installTransport(null));

describe('useLiveSession: the conversation realm on the wire', () => {
  it('opened from All realms, the read, the change and its read-back name the chat realm', async () => {
    const h = mount();
    await ready(h);
    act(() => h.result.current.save(CHANGE));
    await waitFor(() => expect(h.result.current.change?.kind).toBe('done'));
    expect(agentCalls().filter((c) => c.method === 'PATCH')).toHaveLength(1);
    expect(sessionReads().length).toBeGreaterThanOrEqual(2);
    expect(agentCalls().map(realmOf)).toEqual(agentCalls().map(() => R2));
  });

  it('after the page moves to another realm mid-change, Check again still reads in the chat realm', async () => {
    W.lands = false;
    const h = mount();
    await ready(h);
    W.holdWrites = true;
    act(() => h.result.current.save(CHANGE));
    await waitFor(() => expect(W.heldWrites).toHaveLength(1));
    act(() => {
      setRealm(R1);
      bump('switch');
    });
    await act(async () => { for (const f of W.heldWrites.splice(0)) f(); });
    await waitFor(() => expect(h.result.current.change?.kind).toBe('pending'));
    await ready(h);
    W.model = CHANGE.value;
    calls.length = 0;
    let proved = false;
    await act(async () => { proved = await h.result.current.check(); });
    expect(proved).toBe(true);
    expect(agentCalls().length).toBeGreaterThan(0);
    expect(agentCalls().map(realmOf)).toEqual(agentCalls().map(() => R2));
    expect(agentCalls().some((c) => c.method === 'PATCH')).toBe(false);
  });
});

describe('useLiveSession: an attempt belongs to the account that sent it', () => {
  it('the next account on this process never sees it, and a late answer is not read back under that account', async () => {
    const h = mount();
    await ready(h);
    W.holdWrites = true;
    act(() => h.result.current.save(CHANGE));
    await waitFor(() => expect(W.heldWrites).toHaveLength(1));
    h.unmount();

    act(() => signInAs(OTHER, 'sid0000000000002'));
    const before = sessionReads().length;
    await act(async () => { for (const f of W.heldWrites.splice(0)) f(); });
    await flush();
    expect(sessionReads().length).toBe(before);
    W.holdWrites = false;
    const next = mount();
    await ready(next);
    expect(next.result.current.change).toBeNull();

    next.unmount();
    act(() => signInAs(UID, 'sid0000000000001'));
    const back = mount();
    await ready(back);
    expect(back.result.current.change?.kind).toBe('pending');
  });
});
